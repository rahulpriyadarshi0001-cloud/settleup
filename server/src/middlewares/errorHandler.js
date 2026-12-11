import AppError from "../utils/AppError.js";

export const notFoundHandler = (req , res , next) => {
  const error = new AppError(`Route ${req.originalUrl} not found`,404);
  next(error);
};
export const errorHandler = (err , req , res , next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success:false,
    message:err.message||"internal server Error",
    ...(process.env.NODE_ENV === "development" && {stack:err.stack}),
  });

};
