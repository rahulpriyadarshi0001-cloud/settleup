import {
  addMemberByEmail,
  createGroup,
  getGroupById,
  getUserGroups,
} from "../services/groupService.js";
import { getGroupActivity } from "../services/activityService.js";
import { createGroupInvite } from "../services/inviteService.js";

export const createGroupHandler = async (req, res, next) => {
  try {
    const group = await createGroup({
      name: req.body.name,
      userId: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Group created successfully",
      data: { group },
    });
  } catch (err) {
    next(err);
  }
};

export const getMyGroupsHandler = async (req, res, next) => {
  try {
    const groups = await getUserGroups(req.user.id);
    res.status(200).json({
      success: true,
      data: { groups },
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupByIdHandler = async (req, res, next) => {
  try {
    const group = await getGroupById(Number(req.params.id));
    res.status(200).json({
      success: true,
      data: { group },
    });
  } catch (err) {
    next(err);
  }
};

export const addMemberHandler = async (req, res, next) => {
  try {
    const member = await addMemberByEmail({
      groupId: Number(req.params.id),
      requesterId: req.user.id,
      email: req.body.email,
    });

    res.status(201).json({
      success: true,
      message: "Member added",
      data: { member },
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupActivityHandler = async (req, res, next) => {
  try {
    const activities = await getGroupActivity(Number(req.params.id), req.query.limit);
    res.status(200).json({
      success: true,
      data: { activities },
    });
  } catch (err) {
    next(err);
  }
};

export const createInviteHandler = async (req, res, next) => {
  try {
    const invite = await createGroupInvite({
      groupId: Number(req.params.id),
      userId: req.user.id,
    });
    res.status(201).json({
      success: true,
      message: "Invite link created",
      data: { invite },
    });
  } catch (err) {
    next(err);
  }
};
