import { createGroup,getUserGroups } from "../services/groupService.js";
import { getGroupById, addMemberByEmail } from "../services/groupService.js";

export const createGroupHandler = async(req, res, next) => {
  try{
    const group = await createGroup({
      name: req.body.name,
      userId:req.user.id
    });

    res.status(201).json({
      success: true,
      message:"Group Created successfully",
      data:{ group },
    });
  } catch (err) {
    next(err);
  }
};

export const getMyGroupsHandler = async(req, res, next) => {
  try{
      const groups = await getUserGroups(req.user.id);

    res.status(200).json({
      success: true,
      data:{ groups }
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupByIdHandler = async(req, res, next) => {
  try{
      const group = await getGroupById(Number(req.params.id));

    res.status(200).json({
      success: true,
      data:{ group }
    });
  } catch (err) {
    next(err);
  }
};


export const addMemberHandler = async(req, res, next) => {
  try{
      const member = await addMemberByEmail({
        groupId: Number(req.params.id),
        email:req.body.email
      });

    res.status(201).json({
      success: true,
      message: "member added",
      data:{ member }
    });
  } catch (err) {
    next(err);
  }
};

