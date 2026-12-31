function errorHandler(error, _request, response, _next) {
  console.error(error);
  if (error.type === "entity.parse.failed" || error.statusCode === 400) {
    return response.status(400).json({ error: "Request body must be valid JSON" });
  }
  if (error.code === "22P02") {
    return response.status(400).json({ error: "Invalid parameter value" });
  }
  response.status(500).json({ error: "Internal server error" });
}

module.exports = errorHandler;
