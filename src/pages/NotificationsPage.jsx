import React from "react";
import { Bell, Loader2 } from "lucide-react";
import AppHeader from "../components/AppHeader";
import BottomTabBar from "../components/BottomTabBar";
import NotificationItem from "../components/notifications/NotificationItem";
import { useNotifications, useMarkNotificationsRead } from "../hooks/useNotifications";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Every notification (most recent 50), with Approve / Deny on open join requests. Laid out like the
// dashboard: sky header, full width, the list in the main column and a summary in a 320px side column.
export default function NotificationsPage() {
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const all = notifications.data || [];
  const unreadCount = all.filter((n) => !n.read_at).length;
  const waiting = all.filter((n) => n.type === "join_request" && !n.data?.resolution).length;
  const thisWeek = all.filter((n) => Date.now() - new Date(n.created_at).getTime() < WEEK_MS).length;

  const summary = [
    { value: unreadCount, label: "unread" },
    { value: waiting, label: waiting === 1 ? "join request" : "join requests" },
    { value: thisWeek, label: "this week" },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-white pb-24 text-ink-800 sm:pb-10">
      <AppHeader sticky quizStyle />

      <div className="grid grid-cols-1 px-4 py-7 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-brand-100 pb-5 lg:col-span-2">
          <div>
            <h1 className="text-2xl font-extrabold">Notifications</h1>
            <p className="text-slate-600">
              {waiting > 0
                ? `${waiting} join request${waiting === 1 ? "" : "s"} waiting for you`
                : "Join requests, new crew members and itinerary updates."}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={() => markRead.mutate()}
              className="rounded-xl border-2 border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-orchid-300 hover:text-orchid-800"
            >
              Mark all read
            </button>
          )}
        </div>

        {/* Main column: the list */}
        <main className="min-w-0 border-b-2 border-brand-100 lg:border-b-0 lg:border-r-2 lg:pr-6">
          {notifications.isLoading ? (
            <div className="py-12 text-center text-slate-400">
              <Loader2 className="mx-auto animate-spin" />
            </div>
          ) : notifications.isError ? (
            <p className="py-10 text-center text-sm text-red-600">Couldn't load notifications: {notifications.error.message}</p>
          ) : all.length === 0 ? (
            <div className="px-6 py-12 text-center text-slate-600">
              <Bell className="mx-auto mb-3 text-slate-300" size={36} />
              <p className="font-semibold text-slate-800">No notifications yet</p>
              <p className="mt-1 text-sm">When someone asks to join one of your trips, or an itinerary is ready, you'll see it here.</p>
            </div>
          ) : (
            <ul>
              {all.map((n) => (
                <NotificationItem key={n.id} notification={n} />
              ))}
            </ul>
          )}
        </main>

        {/* Side column: a summary, styled like the dashboard's "Your travels" */}
        <aside className="min-w-0 lg:pl-6">
          <section className="border-b-2 border-brand-100 py-5">
            <h2 className="text-base font-extrabold">At a glance</h2>
            <div className="mt-4 grid grid-cols-3 divide-x-2 divide-brand-100 text-center">
              {summary.map((i) => (
                <div key={i.label} className="px-1">
                  <div className="text-4xl font-extrabold leading-none tracking-tight text-brand-700 tabular-nums">{i.value}</div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-600">{i.label}</div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-600">Shows your 50 most recent notifications. The list refreshes every minute.</p>
          </section>
        </aside>
      </div>
      <BottomTabBar />
    </div>
  );
}
