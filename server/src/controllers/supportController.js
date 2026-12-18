import { createSupportTicket, getUserSupportTickets } from "../services/supportService.js";

export const createSupportTicketHandler = async (req, res, next) => {
  try {
    const ticket = await createSupportTicket({
      userId: req.user.id,
      ...req.body,
    });
    res.status(201).json({
      success: true,
      message: "Support ticket submitted",
      data: { ticket },
    });
  } catch (err) {
    next(err);
  }
};

export const getMySupportTicketsHandler = async (req, res, next) => {
  try {
    const tickets = await getUserSupportTickets(req.user.id);
    res.status(200).json({
      success: true,
      data: { tickets },
    });
  } catch (err) {
    next(err);
  }
};
