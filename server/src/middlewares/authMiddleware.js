import jwt from "jsonwebtoken";
import AppError from "../utils/AppError.js";

export const authenticate = (req, res , next) => {
  const authHeader = req.headers.authorization;

  if(!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(new AppError("Authentication required please log in.",401));
  }

  const token = authHeader.split(" ")[1];

  try{
    const decoded = jwt.verify(token,process.env.JWT_SECRET);
    req.user = {
      id:decoded.userId,
      email:decoded.email,
    };
    next();
  } catch (err) {
    return next(new AppError("Invalid or expired token",403));
  }
};