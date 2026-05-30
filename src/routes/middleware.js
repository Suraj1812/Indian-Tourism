export const requireAdminKey = (adminApiKey) => (request, response, next) => {
  if (!adminApiKey) return next();
  const provided = request.get("x-admin-key") || request.body?.adminKey || request.query?.adminKey;
  if (provided === adminApiKey) return next();
  return response.status(401).json({
    error: "Admin key required",
    message: "Set x-admin-key to save new scraped places.",
  });
};

export const asyncRoute = (handler) => async (request, response, next) => {
  try {
    await handler(request, response, next);
  } catch (error) {
    next(error);
  }
};
