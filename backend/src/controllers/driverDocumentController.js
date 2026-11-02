const path = require("path");
const pool = require("../database/pool");
const { queueAdminNotification, queueNotifications } = require("../services/notificationService");

const requiredDocumentTypes = [
  "profile_image",
  "driving_license",
  "vehicle_document",
  "insurance_document",
];

function documentSummary(rows) {
  return requiredDocumentTypes.map((type) => {
    const document = rows.find((item) => item.document_type === type);
    return document || { document_type: type, status: "missing" };
  });
}

async function getDriverDocuments(request, response, next) {
  try {
    const profile = await pool.query(
      `SELECT vehicle_make, vehicle_model, vehicle_number, address, city
       FROM driver_profiles WHERE driver_id = $1`,
      [request.user.sub]
    );
    const documents = await pool.query(
      `SELECT id, document_type, original_name, mime_type, status,
              rejection_reason, uploaded_at, reviewed_at
       FROM driver_documents WHERE driver_id = $1 ORDER BY document_type`,
      [request.user.sub]
    );
    return response.json({ data: { profile: profile.rows[0] || {}, documents: documentSummary(documents.rows) } });
  } catch (error) {
    return next(error);
  }
}

async function uploadDriverDocuments(request, response, next) {
  const { vehicleMake, vehicleModel, vehicleNumber, address, city } = request.body;
  const files = request.files || {};
  if ([vehicleMake, vehicleModel, vehicleNumber, address, city].some((value) => typeof value !== "string" || !value.trim())) {
    return response.status(400).json({ error: "Vehicle and address details are required" });
  }

  try {
    const existing = await pool.query(
      "SELECT document_type FROM driver_documents WHERE driver_id = $1",
      [request.user.sub]
    );
    const existingTypes = new Set(existing.rows.map((row) => row.document_type));
    const missing = requiredDocumentTypes.filter(
      (type) => !files[type]?.[0] && !existingTypes.has(type)
    );
    if (missing.length) {
      return response.status(400).json({ error: `Required documents missing: ${missing.join(", ")}` });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO driver_profiles (driver_id, vehicle_make, vehicle_model, vehicle_number, address, city)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (driver_id) DO UPDATE SET vehicle_make = EXCLUDED.vehicle_make,
           vehicle_model = EXCLUDED.vehicle_model, vehicle_number = EXCLUDED.vehicle_number,
           address = EXCLUDED.address, city = EXCLUDED.city, updated_at = NOW()`,
        [request.user.sub, vehicleMake.trim(), vehicleModel.trim(), vehicleNumber.trim(), address.trim(), city.trim()]
      );
      for (const type of requiredDocumentTypes) {
        if (!files[type]?.[0]) {
          continue;
        }
        const file = files[type][0];
        const storedName = `${request.user.sub}-${type}-${Date.now()}${path.extname(file.originalname)}`;
        const documentData = file.buffer;
        await client.query(
          `INSERT INTO driver_documents
             (driver_id, document_type, original_name, stored_name, document_data, mime_type, status, rejection_reason, reviewed_at, reviewed_by)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending', NULL, NULL, NULL)
           ON CONFLICT (driver_id, document_type) DO UPDATE SET original_name = EXCLUDED.original_name,
             stored_name = EXCLUDED.stored_name, document_data = EXCLUDED.document_data,
             mime_type = EXCLUDED.mime_type,
             status = 'pending', rejection_reason = NULL, reviewed_at = NULL, reviewed_by = NULL,
             uploaded_at = NOW()`,
          [request.user.sub, type, file.originalname, storedName, documentData, file.mimetype]
        );
        if (type === "profile_image") {
          await client.query(
            `UPDATE users
             SET profile_image_data = $1, profile_image_mime_type = $2, profile_image_name = $3
             WHERE id = $4`,
            [file.buffer, file.mimetype, file.originalname, request.user.sub]
          );
        }
      }
      await client.query("UPDATE users SET driver_approved = FALSE WHERE id = $1 AND role = 'driver'", [request.user.sub]);
      await client.query("COMMIT");
      queueAdminNotification(
        "driver_documents_submitted",
        "Driver documents submitted",
        "A driver submitted documents for verification.",
        { driverId: request.user.sub }
      );
      return response.status(201).json({ data: { submitted: true, status: "pending" } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    return next(error);
  }
}

async function listDriverDocuments(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT u.id AS driver_id, u.name, u.email, u.phone, u.driver_approved,
              p.vehicle_make, p.vehicle_model, p.vehicle_number, p.address, p.city,
              d.id, d.document_type, d.original_name, d.mime_type, d.status,
              d.rejection_reason, d.uploaded_at, d.reviewed_at
       FROM users u
       LEFT JOIN driver_profiles p ON p.driver_id = u.id
       LEFT JOIN driver_documents d ON d.driver_id = u.id
       WHERE u.role = 'driver'
       ORDER BY u.id DESC, d.document_type`,
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function reviewDriverDocument(request, response, next) {
  const documentId = Number(request.params.id);
  const { status, rejectionReason } = request.body;
  if (!Number.isInteger(documentId) || !["approved", "rejected"].includes(status)) {
    return response.status(400).json({ error: "valid document id and review status are required" });
  }
  try {
    const result = await pool.query(
      `UPDATE driver_documents SET status = $1, rejection_reason = $2,
              reviewed_at = NOW(), reviewed_by = $3
       WHERE id = $4
       RETURNING id, driver_id, document_type, status, rejection_reason`,
      [status, status === "rejected" ? String(rejectionReason || "").trim() || "Document requires correction" : null, request.user.sub, documentId]
    );
    if (!result.rowCount) return response.status(404).json({ error: "document not found" });
    if (status === "rejected") {
      await pool.query("UPDATE users SET driver_approved = FALSE WHERE id = $1", [result.rows[0].driver_id]);
    }
    queueNotifications(
      [result.rows[0].driver_id],
      `document_${status}`,
      `Document ${status}`,
      `Your ${result.rows[0].document_type.replaceAll("_", " ")} was ${status}.`,
      { documentId, status }
    );
    queueAdminNotification(
      `document_${status}`,
      `Document ${status}`,
      `A driver document was ${status}.`,
      { documentId, driverId: result.rows[0].driver_id, status }
    );
    return response.json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function approveDriverDocuments(request, response, next) {
  const driverId = Number(request.params.id);
  try {
    const result = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE document_type IN ('profile_image', 'driving_license', 'vehicle_document', 'insurance_document') AND status = 'approved')::integer AS approved_count
       FROM driver_documents WHERE driver_id = $1`,
      [driverId]
    );
    if (!result.rows[0] || Number(result.rows[0].approved_count) !== requiredDocumentTypes.length) {
      return response.status(400).json({ error: "All four required documents must be approved first" });
    }
    const updated = await pool.query(
      `UPDATE users SET driver_approved = TRUE WHERE id = $1 AND role = 'driver'
       RETURNING id, name, email, role, driver_approved`,
      [driverId]
    );
    if (!updated.rowCount) return response.status(404).json({ error: "driver not found" });
    queueNotifications(
      [driverId],
      "driver_approved",
      "Driver account approved",
      "Your driver account has been approved. You can now publish rides.",
      { driverId }
    );
    queueAdminNotification(
      "driver_approved",
      "Driver approved",
      "A driver account has been approved.",
      { driverId }
    );
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

function serveDriverDocument(request, response, next) {
  pool.query("SELECT document_data, mime_type, driver_id FROM driver_documents WHERE id = $1", [request.params.id])
    .then((result) => {
      if (!result.rows[0]) return response.status(404).json({ error: "document not found" });
      if (request.user.role !== "admin" && Number(request.user.sub) !== result.rows[0].driver_id) {
        return response.status(403).json({ error: "You cannot access this document" });
      }
      if (!result.rows[0].document_data) return response.status(404).json({ error: "document data not found" });
      response.type(result.rows[0].mime_type);
      return response.send(result.rows[0].document_data);
    })
    .catch(next);
}

async function previewDriverDocument(request, response, next) {
  try {
    const result = await pool.query(
      "SELECT document_data, mime_type, driver_id FROM driver_documents WHERE id = $1",
      [request.params.id]
    );
    const document = result.rows[0];
    if (!document) return response.status(404).json({ error: "document not found" });
    if (request.user.role !== "admin" && Number(request.user.sub) !== document.driver_id) {
      return response.status(403).json({ error: "You cannot access this document" });
    }
    if (!document.document_data) {
      return response.status(404).json({ error: "document data not found" });
    }
    return response.json({
      data: {
        mimeType: document.mime_type,
        base64: document.document_data.toString("base64"),
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDriverDocuments,
  uploadDriverDocuments,
  listDriverDocuments,
  reviewDriverDocument,
  approveDriverDocuments,
  serveDriverDocument,
  previewDriverDocument,
};
