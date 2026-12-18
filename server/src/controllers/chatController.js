import { getGroupMessages, postGroupMessage } from "../services/chatService.js";

export const getGroupMessagesHandler = async (req, res, next) => {
  try {
    const messages = await getGroupMessages(Number(req.params.id), req.query.limit);
    res.status(200).json({
      success: true,
      data: { messages },
    });
  } catch (err) {
    next(err);
  }
};

export const postGroupMessageHandler = async (req, res, next) => {
  try {
    const message = await postGroupMessage({
      groupId: Number(req.params.id),
      senderId: req.user.id,
      body: req.body.body,
      replyToExpenseId: req.body.replyToExpenseId || null,
    });

    res.status(201).json({
      success: true,
      data: { message },
    });
  } catch (err) {
    next(err);
  }
};
