import { createExpense } from "../services/expenseService.js";

export const createExpenseHandler = async (req, res, next) => {
  try {
    const expense = await createExpense({
      groupId: Number(req.params.id),
      requesterId: req.user.id,
      ...req.body,
    });

    res.status(201).json({
      success: true,
      message: "Expense added successfully",
      data: { expense },
    });
  } catch (err) {
    next(err);
  }
};