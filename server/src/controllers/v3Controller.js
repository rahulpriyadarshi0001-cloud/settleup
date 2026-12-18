import { getFxRates } from "../utils/fxRates.js";
import { scanReceiptImage } from "../services/ocrService.js";
import { getGroupNudges, sendFriendlyNudge } from "../services/nudgeService.js";
import {
  createRecurringExpense,
  deleteRecurringExpense,
  getGroupRecurringExpenses,
  runDueRecurringExpenses,
  toggleRecurringExpense,
} from "../services/recurringService.js";
import { exportGroupLedgerCsv, getGroupAnalytics } from "../services/expenseService.js";

export const getFxRatesHandler = async (req, res, next) => {
  try {
    const data = await getFxRates();
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

export const scanReceiptHandler = async (req, res, next) => {
  try {
    const parsed = await scanReceiptImage(req.body);
    res.status(200).json({ success: true, data: parsed });
  } catch (err) {
    next(err);
  }
};

export const createNudgeHandler = async (req, res, next) => {
  try {
    const nudge = await sendFriendlyNudge({
      groupId: Number(req.params.id),
      fromUserId: req.user.id,
      toUserId: req.body.toUserId,
      amountPaise: req.body.amountPaise,
      customMessage: req.body.message || "",
    });
    res.status(201).json({
      success: true,
      message: "Friendly reminder sent to group chat!",
      data: { nudge },
    });
  } catch (err) {
    next(err);
  }
};

export const getNudgesHandler = async (req, res, next) => {
  try {
    const nudges = await getGroupNudges(Number(req.params.id));
    res.status(200).json({ success: true, data: { nudges } });
  } catch (err) {
    next(err);
  }
};

export const getRecurringHandler = async (req, res, next) => {
  try {
    const rules = await getGroupRecurringExpenses(Number(req.params.id));
    res.status(200).json({ success: true, data: { rules } });
  } catch (err) {
    next(err);
  }
};

export const createRecurringHandler = async (req, res, next) => {
  try {
    const rule = await createRecurringExpense({
      groupId: Number(req.params.id),
      requesterId: req.user.id,
      ...req.body,
    });
    res.status(201).json({
      success: true,
      message: "Recurring bill scheduled",
      data: { rule },
    });
  } catch (err) {
    next(err);
  }
};

export const toggleRecurringHandler = async (req, res, next) => {
  try {
    const rule = await toggleRecurringExpense({
      groupId: Number(req.params.id),
      recurringId: Number(req.params.recurringId),
      isActive: req.body.isActive,
    });
    res.status(200).json({ success: true, data: { rule } });
  } catch (err) {
    next(err);
  }
};

export const deleteRecurringHandler = async (req, res, next) => {
  try {
    await deleteRecurringExpense({
      groupId: Number(req.params.id),
      recurringId: Number(req.params.recurringId),
    });
    res.status(200).json({ success: true, message: "Recurring bill removed" });
  } catch (err) {
    next(err);
  }
};

export const runDueRecurringHandler = async (req, res, next) => {
  try {
    const generated = await runDueRecurringExpenses(Number(req.params.id));
    res.status(200).json({
      success: true,
      message: `Processed ${generated.length} due recurring bill(s)`,
      data: { generated },
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupAnalyticsHandler = async (req, res, next) => {
  try {
    const analytics = await getGroupAnalytics(Number(req.params.id));
    res.status(200).json({ success: true, data: analytics });
  } catch (err) {
    next(err);
  }
};

export const exportGroupCsvHandler = async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const csv = await exportGroupLedgerCsv(groupId);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="settleup-group-${groupId}.csv"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
};
