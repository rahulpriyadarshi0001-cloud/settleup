import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";

export const requireGroupMember = async (req, res , next) => {
  try{
    const groupId = Number(req.params.id);

    if(!Number.isInteger(groupId) || groupId <= 0){
      return next(new AppError("Invalid Group ID",400));
    }

    const result = await pool.query(
      "SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2",[groupId,req.user.id]
    );

    if (result.rows.length === 0){
      return next(new AppError("Access denied. you are not a member of this group.",403));
    }
    req.groupRole = result.rows[0].role;
    next();

  }catch(err){
    next(err);
  }
};