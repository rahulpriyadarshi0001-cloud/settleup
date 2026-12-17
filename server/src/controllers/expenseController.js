import {
  createExpense,
  deleteExpense,
  getGroupExpenses,
} from "../services/expenseService.js";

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
