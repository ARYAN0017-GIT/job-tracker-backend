import jwt from "jsonwebtoken";
import User from "../model/User.js";

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findById(decoded.id).select("-password");

      return next();
    } catch (error) {
      const err = new Error(
        "Access denied: Security token failed verification matrix",
      );
      err.status = 401;
      return next(err);
    }
  }

  if (!token) {
    const err = new Error(
      "Access denied: No authorization bearer token supplied",
    );
    err.status = 401;
    return next(err);
  }
};
