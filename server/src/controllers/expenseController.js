import {
  createExpense,
  deleteExpense,
  getGroupExpenses,
  updateExpense,
} from "../services/expenseService.js";

export const createExpenseHandler = async (req, res, next) => {
  try {
    const idempotencyKey = req.header("Idempotency-Key") || null;
    const expense = await createExpense({
      groupId: Number(req.params.id),
      requesterId: req.user.id,
      idempotencyKey,
      ...req.body,
    });

    res.status(expense._idempotentHit ? 200 : 201).json({
      success: true,
      message: expense._idempotentHit
        ? "Expense already recorded (idempotent)"
        : "Expense added successfully",
      data: { expense },
    });
  } catch (err) {
    next(err);
  }
};

export const updateExpenseHandler = async (req, res, next) => {
  try {
    const expense = await updateExpense({
      expenseId: Number(req.params.expenseId),
      requesterId: req.user.id,
      ...req.body,
    });

    res.status(200).json({
      success: true,
      message: "Expense updated successfully",
      data: { expense },
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupExpensesHandler = async (req, res, next) => {
  try {
    const result = await getGroupExpenses({
      groupId: Number(req.params.id),
      page: req.query.page,
      limit: req.query.limit,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

export const deleteExpenseHandler = async (req, res, next) => {
  try {
    const deleted = await deleteExpense({
      expenseId: Number(req.params.expenseId),
      requesterId: req.user.id,
    });

    res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
      data: { deleted },
    });
  } catch (err) {
    next(err);
  }
};
