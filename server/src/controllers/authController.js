import { getUserById, loginUser, registerUser } from "../services/authService.js"

export const register = async(req, res, next) => {
  try{
    const user = await registerUser(req.body);

    res.status(201).json({
      success: true,
      message:"user registered successfully",
      data:{ user },
    });
  } catch (err) {
    next(err);
  }
};

export const login = async(req, res, next) => {
  try{
    const data = await loginUser(req.body);

    res.status(200).json({
      success: true,
      message:"user login successfully",
      data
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