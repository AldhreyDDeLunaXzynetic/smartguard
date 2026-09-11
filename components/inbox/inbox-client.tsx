"use client";

/* eslint-disable @next/next/no-img-element */

import {
    useCallback,
    useEffect,
    useState,
} from "react";

import {
    Bell,
    Check,
    CheckCheck,
    CheckCircle2,
    Clock,
    Crown,
    Eye,
    Inbox as InboxIcon,
    Loader2,
    Mail,
    PlugZap,
    RefreshCw,
    Shield,
    ShieldAlert,
    Trash2,
    UserCheck,
    UserMinus,
    Users,
    X,
    XCircle,
} from "lucide-react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { getBuiltInApplianceImageUrl } from "@/lib/appliance-images";

import type {
    InboxRequestItem,
    InboxSystemMessage,
} from "@/app/api/inbox/route";

type Props = {
    initialRequests: InboxRequestItem[];
    initialSystemMessages: InboxSystemMessage[];
};

export default function InboxClient({
    initialRequests,
    initialSystemMessages,
}: Props) {
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<"requests" | "system">(
        initialRequests.length > 0 ? "requests" : "system",
    );

    const [requests, setRequests] = useState<InboxRequestItem[]>(initialRequests);
    const [systemMessages, setSystemMessages] = useState<InboxSystemMessage[]>(initialSystemMessages);

    const [processingId, setProcessingId] = useState<string | null>(null);
    const [actionMessage, setActionMessage] = useState<{
        type: "success" | "error";
        text: string;
    } | null>(null);

    const [markingAllRead, setMarkingAllRead] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const unreadSystemCount = systemMessages.filter((m) => !m.readAt).length;
    const requestsCount = requests.length;

    // Refresh inbox data
    const refreshInbox = useCallback(async () => {
        setRefreshing(true);
        try {
            const res = await fetch("/api/inbox");
            if (res.ok) {
                const data = await res.json();
                setRequests(data.requests ?? []);
                setSystemMessages(data.systemMessages ?? []);
            }
        } catch (e) {
            console.error("Failed to refresh inbox:", e);
        } finally {
            setRefreshing(false);
        }
    }, []);

    // Handle invitation response (Accept / Reject)
    async function handleInvitationAction(
        invitationId: string,
        action: "accept" | "reject",
    ) {
        setProcessingId(invitationId);
        setActionMessage(null);

        try {
            const res = await fetch(`/api/invitations/${invitationId}/${action}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
            });

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || `Failed to ${action} invitation.`,
                });
                return;
            }

            // Remove from list optimistically
            setRequests((prev) => prev.filter((r) => r.id !== invitationId));

            setActionMessage({
                type: "success",
                text: data.message || `Invitation ${action === "accept" ? "accepted" : "declined"}.`,
            });

            // Trigger router refresh so devices & navigation update
            router.refresh();
        } catch (err) {
            console.error(`Error during invitation ${action}:`, err);
            setActionMessage({
                type: "error",
                text: "An unexpected error occurred. Please try again.",
            });
        } finally {
            setProcessingId(null);
        }
    }

    // Mark single message as read
    async function handleMarkRead(messageId: string) {
        try {
            // Optimistic update
            setSystemMessages((prev) =>
                prev.map((m) =>
                    m.id === messageId
                        ? { ...m, readAt: new Date().toISOString() }
                        : m,
                ),
            );

            await fetch("/api/inbox/read", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ messageId }),
            });
        } catch (err) {
            console.error("Error marking message as read:", err);
        }
    }

    // Mark all system messages as read
    async function handleMarkAllRead() {
        if (unreadSystemCount === 0) return;
        setMarkingAllRead(true);
        try {
            // Optimistic update
            const now = new Date().toISOString();
            setSystemMessages((prev) =>
                prev.map((m) => ({ ...m, readAt: m.readAt || now })),
            );

            await fetch("/api/inbox/read", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ all: true }),
            });
        } catch (err) {
            console.error("Error marking all read:", err);
        } finally {
            setMarkingAllRead(false);
        }
    }

    // Delete a system message
    async function handleDeleteMessage(messageId: string) {
        try {
            setSystemMessages((prev) => prev.filter((m) => m.id !== messageId));

            await fetch(`/api/inbox/messages/${messageId}`, {
                method: "DELETE",
            });
        } catch (err) {
            console.error("Error deleting message:", err);
        }
    }

    function formatTime(isoString: string) {
        try {
            const date = new Date(isoString);
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffMins = Math.floor(diffMs / (1000 * 60));
            const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
            const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

            if (diffMins < 1) return "Just now";
            if (diffMins < 60) return `${diffMins}m ago`;
            if (diffHours < 24) return `${diffHours}h ago`;
            if (diffDays < 7) return `${diffDays}d ago`;

            return date.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
            });
        } catch {
            return "";
        }
    }

    function getSystemMessageIcon(msg: InboxSystemMessage) {
        const action = msg.metadata?.action as string | undefined;

        if (action === "primary_ownership_received" || action === "primary_ownership_transferred") {
            return <Crown className="size-4 text-amber-500" />;
        }
        if (action === "invitation_accepted") {
            return <UserCheck className="size-4 text-[#007A58]" />;
        }
        if (action === "invitation_rejected") {
            return <XCircle className="size-4 text-rose-500" />;
        }
        if (action === "member_removed") {
            return <UserMinus className="size-4 text-rose-500" />;
        }
        if (action === "role_change") {
            return <Shield className="size-4 text-sky-500" />;
        }
        return <Bell className="size-4 text-[#66736E]" />;
    }

    return (
        <div className="mx-auto w-full max-w-[1000px] space-y-6">
            {/* HEADER */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#007A58]">
                        SmartGuard
                    </p>
                    <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#17211D]">
                        Inbox
                    </h1>
                    <p className="mt-1 text-[12px] leading-5 text-[#66736E]">
                        Device access invitations and account notifications.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={refreshInbox}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#D9E1DE] bg-white px-3 py-2 text-[12px] font-medium text-[#33413C] shadow-sm transition hover:bg-[#F2F5F4] disabled:opacity-60"
                        title="Refresh inbox"
                    >
                        <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        <span>Refresh</span>
                    </button>

                    {activeTab === "system" && unreadSystemCount > 0 && (
                        <button
                            type="button"
                            onClick={handleMarkAllRead}
                            disabled={markingAllRead}
                            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#D9E1DE] bg-white px-3.5 py-2 text-[12px] font-medium text-[#007A58] shadow-sm transition hover:bg-[#ECFDF7] disabled:opacity-60"
                        >
                            {markingAllRead ? (
                                <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                                <CheckCheck className="size-3.5" />
                            )}
                            <span>Mark all as read</span>
                        </button>
                    )}
                </div>
            </div>

            {/* FEEDBACK BANNER */}
            {actionMessage && (
                <div
                    className={`flex items-center justify-between rounded-[12px] p-3.5 text-[13px] ${
                        actionMessage.type === "success"
                            ? "border border-[#A7F3D0] bg-[#ECFDF7] text-[#065F46]"
                            : "border border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        {actionMessage.type === "success" ? (
                            <CheckCircle2 className="size-4 shrink-0 text-[#007A58]" />
                        ) : (
                            <ShieldAlert className="size-4 shrink-0 text-rose-600" />
                        )}
                        <span>{actionMessage.text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActionMessage(null)}
                        className="rounded p-1 opacity-70 hover:opacity-100"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {/* TABS */}
            <div className="flex items-center gap-2 border-b border-[#D9E1DE]">
                <button
                    type="button"
                    onClick={() => setActiveTab("requests")}
                    className={`relative flex items-center gap-2 px-4 py-3 text-[13px] font-semibold transition ${
                        activeTab === "requests"
                            ? "text-[#007A58]"
                            : "text-[#66736E] hover:text-[#17211D]"
                    }`}
                >
                    <Mail className="size-4" />
                    <span>Requests</span>
                    {requestsCount > 0 && (
                        <span className="flex size-5 items-center justify-center rounded-full bg-[#007A58] text-[11px] font-bold text-white shadow-sm">
                            {requestsCount}
                        </span>
                    )}
                    {activeTab === "requests" && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#007A58]" />
                    )}
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab("system")}
                    className={`relative flex items-center gap-2 px-4 py-3 text-[13px] font-semibold transition ${
                        activeTab === "system"
                            ? "text-[#007A58]"
                            : "text-[#66736E] hover:text-[#17211D]"
                    }`}
                >
                    <Bell className="size-4" />
                    <span>System</span>
                    {unreadSystemCount > 0 && (
                        <span className="flex size-5 items-center justify-center rounded-full bg-[#007A58] text-[11px] font-bold text-white shadow-sm">
                            {unreadSystemCount}
                        </span>
                    )}
                    {activeTab === "system" && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#007A58]" />
                    )}
                </button>
            </div>

            {/* TAB CONTENT: REQUESTS */}
            {activeTab === "requests" && (
                <div className="space-y-4">
                    {requests.length > 0 ? (
                        requests.map((req) => {
                            const isProcessing = processingId === req.id;
                            const applianceKey = req.imageKey || req.applianceType || "generic_appliance";
                            const applianceSvg = getBuiltInApplianceImageUrl(applianceKey);

                            return (
                                <div
                                    key={req.id}
                                    className="relative flex flex-col justify-between gap-4 rounded-[16px] border border-[#D9E1DE] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                                >
                                    <div className="flex items-start gap-4">
                                        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#D9E1DE] bg-[#F7F9F8] p-2">
                                            <img
                                                src={applianceSvg}
                                                alt={req.deviceName}
                                                className="h-full w-full object-contain"
                                            />
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-[15px] font-semibold text-[#17211D]">
                                                    {req.deviceName}
                                                </h3>
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        req.requestedRole === "owner"
                                                            ? "bg-[#ECFDF7] text-[#007A58]"
                                                            : "bg-sky-50 text-sky-700"
                                                    }`}
                                                >
                                                    {req.requestedRole === "owner" ? (
                                                        <>
                                                            <Crown className="size-3" />
                                                            <span>Owner (Full Control)</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Eye className="size-3" />
                                                            <span>Viewer (Read-Only)</span>
                                                        </>
                                                    )}
                                                </span>
                                            </div>

                                            <p className="text-[12px] text-[#66736E]">
                                                <span className="font-medium text-[#33413C]">
                                                    {req.invitedBy.fullName}
                                                </span>{" "}
                                                invited you to access this device.
                                            </p>

                                            <div className="flex items-center gap-3 pt-1 text-[11px] text-[#82938C]">
                                                <span className="flex items-center gap-1">
                                                    <Clock className="size-3" />
                                                    {formatTime(req.createdAt)}
                                                </span>
                                                {req.deviceLocation && (
                                                    <span>• {req.deviceLocation}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* ACTIONS */}
                                    <div className="flex items-center gap-2 pt-2 sm:pt-0">
                                        <button
                                            type="button"
                                            onClick={() => handleInvitationAction(req.id, "reject")}
                                            disabled={isProcessing}
                                            className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#D9E1DE] bg-white px-4 py-2 text-[12px] font-semibold text-[#66736E] transition hover:bg-[#F2F5F4] hover:text-rose-600 disabled:opacity-50"
                                        >
                                            {isProcessing ? (
                                                <Loader2 className="size-3.5 animate-spin" />
                                            ) : (
                                                <X className="size-3.5" />
                                            )}
                                            <span>Decline</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleInvitationAction(req.id, "accept")}
                                            disabled={isProcessing}
                                            className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[#007A58] px-5 py-2 text-[12px] font-semibold text-white shadow-sm transition hover:bg-[#006649] disabled:opacity-50"
                                        >
                                            {isProcessing ? (
                                                <Loader2 className="size-3.5 animate-spin" />
                                            ) : (
                                                <Check className="size-3.5" />
                                            )}
                                            <span>Accept</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="rounded-[16px] border border-dashed border-[#C9D4D0] bg-white px-6 py-14 text-center">
                            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                                <InboxIcon className="size-6" />
                            </div>
                            <h3 className="mt-3 text-[15px] font-semibold text-[#33413C]">
                                No pending requests
                            </h3>
                            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-5 text-[#82938C]">
                                When another SmartGuard owner invites you to share or view a device, it will appear here.
                            </p>
                        </div>
                    )}
                </div>
            )}

            {/* TAB CONTENT: SYSTEM */}
            {activeTab === "system" && (
                <div className="space-y-3">
                    {systemMessages.length > 0 ? (
                        systemMessages.map((msg) => {
                            const isUnread = !msg.readAt;

                            return (
                                <div
                                    key={msg.id}
                                    onClick={() => isUnread && handleMarkRead(msg.id)}
                                    className={`group flex items-start justify-between gap-4 rounded-[14px] border p-4 transition ${
                                        isUnread
                                            ? "border-[#A7F3D0] bg-[#F7FCFA] shadow-sm hover:border-[#007A58]"
                                            : "border-[#D9E1DE] bg-white hover:bg-[#FBFDFD]"
                                    }`}
                                >
                                    <div className="flex items-start gap-3.5">
                                        <div
                                            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                                                isUnread
                                                    ? "bg-[#ECFDF7] text-[#007A58]"
                                                    : "bg-[#F2F5F4] text-[#82938C]"
                                            }`}
                                        >
                                            {getSystemMessageIcon(msg)}
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <h4
                                                    className={`text-[13px] ${
                                                        isUnread
                                                            ? "font-semibold text-[#17211D]"
                                                            : "font-medium text-[#33413C]"
                                                    }`}
                                                >
                                                    {msg.title}
                                                </h4>
                                                {isUnread && (
                                                    <span className="size-2 rounded-full bg-[#007A58]" />
                                                )}
                                            </div>

                                            <p className="text-[12px] leading-relaxed text-[#66736E]">
                                                {msg.body}
                                            </p>

                                            <div className="flex items-center gap-2 pt-0.5 text-[10px] text-[#82938C]">
                                                <span>{formatTime(msg.createdAt)}</span>
                                                {msg.relatedDeviceName && (
                                                    <span>• {msg.relatedDeviceName}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* MESSAGE ACTIONS */}
                                    <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                                        {isUnread && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleMarkRead(msg.id);
                                                }}
                                                className="rounded p-1.5 text-[#82938C] transition hover:bg-[#ECFDF7] hover:text-[#007A58]"
                                                title="Mark as read"
                                            >
                                                <Check className="size-3.5" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleDeleteMessage(msg.id);
                                            }}
                                            className="rounded p-1.5 text-[#82938C] transition hover:bg-rose-50 hover:text-rose-600"
                                            title="Delete notification"
                                        >
                                            <Trash2 className="size-3.5" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="rounded-[16px] border border-dashed border-[#C9D4D0] bg-white px-6 py-14 text-center">
                            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                                <Bell className="size-6" />
                            </div>
                            <h3 className="mt-3 text-[15px] font-semibold text-[#33413C]">
                                No system notifications
                            </h3>
                            <p className="mx-auto mt-1 max-w-sm text-[12px] leading-5 text-[#82938C]">
                                Account updates and device membership notices will appear here.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
