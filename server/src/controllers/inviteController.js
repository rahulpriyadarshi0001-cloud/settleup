import { acceptGroupInvite, getInvitePreview } from "../services/inviteService.js";

export const getInvitePreviewHandler = async (req, res, next) => {
  try {
    const invite = await getInvitePreview(req.params.token);
    res.status(200).json({
      success: true,
      data: { invite },
    });
  } catch (err) {
    next(err);
  }
};

export const acceptInviteHandler = async (req, res, next) => {
  try {
    const result = await acceptGroupInvite({
      token: req.params.token,
      userId: req.user.id,
    });
    res.status(200).json({
      success: true,
      message: result.alreadyMember ? "You are already a member of this group" : "Joined group successfully",
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
