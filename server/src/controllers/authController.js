import {
  getUserById,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPassword,
  updateUserProfile,
} from "../services/authService.js";

export const register = async (req, res, next) => {
  try {
    const user = await registerUser(req.body);
    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const data = await loginUser(req.body);
    res.status(200).json({
      success: true,
      message: "User logged in successfully",
      data,
    });
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await getUserById(req.user.id);
    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};

export const forgotPasswordHandler = async (req, res, next) => {
  try {
    const result = await requestPasswordReset(req.body.email);
    res.status(200).json({
      success: true,
      message: "If an account with that email exists, a password reset link has been generated.",
      data: result.devResetToken ? { devResetToken: result.devResetToken } : {},
    });
  } catch (err) {
    next(err);
  }
};

export const resetPasswordHandler = async (req, res, next) => {
  try {
    await resetPassword({
      token: req.body.token,
      newPassword: req.body.password,
    });
    res.status(200).json({
      success: true,
      message: "Password reset successful. You can now sign in with your new password.",
    });
  } catch (err) {
    next(err);
  }
};

export const updateProfileHandler = async (req, res, next) => {
  try {
    const user = await updateUserProfile({
      userId: req.user.id,
      name: req.body.name,
      upiId: req.body.upiId,
    });
    res.status(200).json({
      success: true,
      message: "Profile updated",
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};
