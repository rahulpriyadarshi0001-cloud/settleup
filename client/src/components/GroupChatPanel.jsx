import { MessageSquare, Receipt, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { postGroupMessageApi } from "../api/groupApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatPaiseToINR } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";

export const GroupChatPanel = ({
  groupId,
  messages,
  replyExpense,
  onClearReply,
  typingUsers,
  onEmitTyping,
  onEmitStopTyping,
  onMessageSent,
}) => {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, typingUsers.length]);

  const handleChange = (e) => {
    setText(e.target.value);
    onEmitTyping();
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onEmitStopTyping();
    }, 1200);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    setError(null);
    setSending(true);
    clearTimeout(typingTimerRef.current);
    onEmitStopTyping();

    try {
      const res = await postGroupMessageApi(groupId, {
        body: trimmed,
        replyToExpenseId: replyExpense ? replyExpense.id : null,
      });
      setText("");
      if (onClearReply) onClearReply();
      if (onMessageSent) onMessageSent(res.data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden h-[520px]">
      {/* Chat Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          <span className="text-sm font-bold text-slate-100">Interactive Group Chat</span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
            Live
          </span>
        </div>
        <span className="text-xs text-slate-400">
          Discuss splits, reply to bills &amp; track updates
        </span>
      </div>

      {/* Messages Timeline */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0b1120]/50">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
            <MessageSquare className="h-8 w-8 mb-2 opacity-60" />
            <p className="text-sm font-semibold text-slate-300">No messages yet</p>
            <p className="text-xs mt-1">
              Send a message or click &ldquo;Discuss&rdquo; on any expense to chat about it!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.message_type === "SYSTEM") {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="rounded-full border border-slate-700/80 bg-slate-900/90 px-3.5 py-1 text-xs text-slate-300 shadow-sm">
                    <span className="text-emerald-400 font-bold mr-1">•</span>
                    {msg.body}
                  </div>
                </div>
              );
            }

            const isMine = msg.sender_id === user?.id;
            return (
              <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow ${
                    isMine
                      ? "bg-emerald-600/25 border border-emerald-500/40 text-slate-100 rounded-br-sm"
                      : "bg-slate-800/90 border border-slate-700 text-slate-100 rounded-bl-sm"
                  }`}
                >
                  {!isMine && (
                    <p className="text-[11px] font-bold text-sky-400 mb-0.5">
                      {msg.sender_name || "Member"}
                    </p>
                  )}

                  {msg.reply_to_expense_id && (
                    <div className="mb-1.5 rounded-lg border-l-2 border-emerald-400 bg-slate-950/60 px-2.5 py-1.5 text-xs">
                      <p className="flex items-center gap-1 font-bold text-emerald-300">
                        <Receipt className="h-3 w-3" />
                        {msg.reply_expense_title || "Expense"}
                      </p>
                      {msg.reply_expense_amount_paise && (
                        <p className="text-slate-400">
                          Total: {formatPaiseToINR(msg.reply_expense_amount_paise)}
                        </p>
                      )}
                    </div>
                  )}

                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                  <p className="mt-1 text-right text-[10px] text-slate-400">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}

        {typingUsers.length > 0 && (
          <p className="text-xs italic text-emerald-400 px-1">
            {typingUsers.map((t) => t.userName).join(", ")} typing...
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quoted Expense Reply Preview */}
      {replyExpense && (
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950 px-4 py-2 text-xs">
          <div className="border-l-2 border-emerald-400 pl-2.5">
            <span className="font-bold text-emerald-400">Replying to expense: </span>
            <span className="text-slate-200">{replyExpense.title}</span>{" "}
            <span className="text-slate-400">({formatPaiseToINR(replyExpense.amount_paise)})</span>
          </div>
          <button
            type="button"
            onClick={onClearReply}
            className="text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-1.5 bg-slate-950">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-slate-800 bg-slate-950 p-3"
      >
        <input
          type="text"
          value={text}
          onChange={handleChange}
          placeholder="Message the group about splits or plans..."
          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
};
