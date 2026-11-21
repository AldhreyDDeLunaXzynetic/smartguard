"use client";

/* eslint-disable @next/next/no-img-element */

import {
    useCallback,
    useEffect,
    useState,
} from "react";

import {
    CheckCircle2,
    Clock,
    Crown,
    Eye,
    Loader2,
    Mail,
    Plus,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    UserMinus,
    UserPlus,
    Users,
    X,
} from "lucide-react";

import { useRouter } from "next/navigation";

import type { DeviceMember } from "@/app/api/devices/[deviceId]/members/route";

type PendingInvite = {
    id: string;
    invitedEmail: string;
    requestedRole: string;
    createdAt: string;
    expiresAt: string | null;
};

type Props = {
    deviceId: string;
    deviceName: string;
    isOwner: boolean;
    isPrimaryOwner: boolean;
    onClose?: () => void;
};

export default function DeviceAccessManager({
    deviceId,
    deviceName,
    isOwner,
    isPrimaryOwner,
    onClose,
}: Props) {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [members, setMembers] = useState<DeviceMember[]>([]);
    const [pendingInvitations, setPendingInvitations] = useState<PendingInvite[]>([]);

    // Invite form state
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState<"owner" | "viewer">("viewer");
    const [inviting, setInviting] = useState(false);

    // Action feedback
    const [actionMessage, setActionMessage] = useState<{
        type: "success" | "error";
        text: string;
    } | null>(null);

    const [processingMemberId, setProcessingMemberId] = useState<string | null>(null);
    const [cancellingInviteId, setCancellingInviteId] = useState<string | null>(null);

    // Primary Ownership Transfer Modal state
    const [transferTarget, setTransferTarget] = useState<DeviceMember | null>(null);
    const [transferring, setTransferring] = useState(false);

    // Load members & invitations
    const loadAccessData = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/devices/${deviceId}/members`);
            if (res.ok) {
                const data = await res.json();
                setMembers(data.members ?? []);
                setPendingInvitations(data.pendingInvitations ?? []);
            }
        } catch (err) {
            console.error("Failed to load device members:", err);
            setActionMessage({
                type: "error",
                text: "Failed to load device members.",
            });
        } finally {
            setLoading(false);
        }
    }, [deviceId]);

    useEffect(() => {
        let isCancelled = false;

        async function fetchInitialData() {
            try {
                const res = await fetch(`/api/devices/${deviceId}/members`);
                if (res.ok && !isCancelled) {
                    const data = await res.json();
                    setMembers(data.members ?? []);
                    setPendingInvitations(data.pendingInvitations ?? []);
                }
            } catch (err) {
                if (!isCancelled) {
                    console.error("Failed to load device members:", err);
                    setActionMessage({
                        type: "error",
                        text: "Failed to load device members.",
                    });
                }
            } finally {
                if (!isCancelled) {
                    setLoading(false);
                }
            }
        }

        void fetchInitialData();

        return () => {
            isCancelled = true;
        };
    }, [deviceId]);

    // Send invitation
    async function handleSendInvite(e: React.FormEvent) {
        e.preventDefault();
        if (!inviteEmail.trim()) return;

        setInviting(true);
        setActionMessage(null);

        try {
            const res = await fetch(`/api/devices/${deviceId}/invitations`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: inviteEmail.trim(),
                    requestedRole: inviteRole,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || "Failed to send invitation.",
                });
                return;
            }

            setActionMessage({
                type: "success",
                text: data.message || `Invitation sent to ${inviteEmail}.`,
            });
            setInviteEmail("");
            setInviteRole("viewer");

            // Reload data
            void loadAccessData();
        } catch (err) {
            console.error("Invite send error:", err);
            setActionMessage({
                type: "error",
                text: "Unable to connect to SmartGuard. Please try again.",
            });
        } finally {
            setInviting(false);
        }
    }

    // Cancel invitation
    async function handleCancelInvite(invitationId: string) {
        setCancellingInviteId(invitationId);
        setActionMessage(null);

        try {
            const res = await fetch(
                `/api/devices/${deviceId}/invitations/${invitationId}/cancel`,
                {
                    method: "POST",
                },
            );

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || "Failed to cancel invitation.",
                });
                return;
            }

            setPendingInvitations((prev) =>
                prev.filter((i) => i.id !== invitationId),
            );

            setActionMessage({
                type: "success",
                text: "Invitation cancelled.",
            });
        } catch (err) {
            console.error("Cancel invite error:", err);
            setActionMessage({
                type: "error",
                text: "Failed to cancel invitation.",
            });
        } finally {
            setCancellingInviteId(null);
        }
    }

    // Change member role
    async function handleChangeRole(
        targetUserId: string,
        newRole: "owner" | "viewer",
    ) {
        setProcessingMemberId(targetUserId);
        setActionMessage(null);

        try {
            const res = await fetch(
                `/api/devices/${deviceId}/members/${targetUserId}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ role: newRole }),
                },
            );

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || "Failed to update member role.",
                });
                return;
            }

            setMembers((prev) =>
                prev.map((m) =>
                    m.userId === targetUserId
                        ? { ...m, accessRole: newRole }
                        : m,
                ),
            );

            setActionMessage({
                type: "success",
                text: `Member role updated to ${newRole === "owner" ? "Owner" : "Viewer"}.`,
            });
        } catch (err) {
            console.error("Role change error:", err);
            setActionMessage({
                type: "error",
                text: "Failed to update member role.",
            });
        } finally {
            setProcessingMemberId(null);
        }
    }

    // Remove member
    async function handleRemoveMember(targetUserId: string) {
        setProcessingMemberId(targetUserId);
        setActionMessage(null);

        try {
            const res = await fetch(
                `/api/devices/${deviceId}/members/${targetUserId}`,
                {
                    method: "DELETE",
                },
            );

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || "Failed to remove member.",
                });
                return;
            }

            setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));

            setActionMessage({
                type: "success",
                text: "Member removed from device.",
            });

            router.refresh();
        } catch (err) {
            console.error("Remove member error:", err);
            setActionMessage({
                type: "error",
                text: "Failed to remove member.",
            });
        } finally {
            setProcessingMemberId(null);
        }
    }

    // Execute Primary Ownership Transfer
    async function handleExecuteTransfer() {
        if (!transferTarget) return;

        setTransferring(true);
        setActionMessage(null);

        try {
            const res = await fetch(`/api/devices/${deviceId}/transfer-primary`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    newPrimaryUserId: transferTarget.userId,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setActionMessage({
                    type: "error",
                    text: data.error || "Failed to transfer primary ownership.",
                });
                return;
            }

            setActionMessage({
                type: "success",
                text: `Primary ownership of ${deviceName} was successfully transferred to ${transferTarget.fullName}.`,
            });

            setTransferTarget(null);
            void loadAccessData();
            router.refresh();
        } catch (err) {
            console.error("Primary transfer error:", err);
            setActionMessage({
                type: "error",
                text: "Failed to transfer primary ownership.",
            });
        } finally {
            setTransferring(false);
        }
    }

    return (
        <div className="mt-4 rounded-[14px] border border-[#D9E1DE] bg-[#F7F9F8] p-5 space-y-6">
            {/* HEADER */}
            <div className="flex items-center justify-between border-b border-[#E4EAE7] pb-3">
                <div className="flex items-center gap-2">
                    <Users className="size-4 text-[#007A58]" />
                    <h3 className="text-[14px] font-semibold text-[#17211D]">
                        Share & Manage Access
                    </h3>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={loadAccessData}
                        disabled={loading}
                        className="rounded p-1 text-[#82938C] transition hover:bg-[#E4EAE7] hover:text-[#17211D]"
                        title="Refresh members"
                    >
                        <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>

                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded p-1 text-[#82938C] transition hover:bg-[#E4EAE7] hover:text-[#17211D]"
                            title="Close access panel"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* FEEDBACK BANNER */}
            {actionMessage && (
                <div
                    className={`flex items-center justify-between rounded-[10px] p-3 text-[12px] ${
                        actionMessage.type === "success"
                            ? "border border-[#A7F3D0] bg-[#ECFDF7] text-[#065F46]"
                            : "border border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                >
                    <div className="flex items-center gap-2">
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
                        <X className="size-3.5" />
                    </button>
                </div>
            )}

            {/* INVITE FORM (OWNERS ONLY) */}
            {isOwner && (
                <form
                    onSubmit={handleSendInvite}
                    className="rounded-[12px] border border-[#D9E1DE] bg-white p-4 space-y-3"
                >
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#17211D]">
                        <UserPlus className="size-4 text-[#007A58]" />
                        <span>Invite Someone to Access This Device</span>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                        <div className="relative flex-1">
                            <Mail className="absolute left-3 top-2.5 size-4 text-[#82938C]" />
                            <input
                                type="email"
                                value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                                placeholder="Enter recipient's email address..."
                                required
                                className="w-full rounded-[9px] border border-[#D9E1DE] bg-white py-2 pl-9 pr-3 text-[13px] text-[#17211D] placeholder-[#82938C] outline-none transition focus:border-[#007A58] focus:ring-1 focus:ring-[#007A58]"
                            />
                        </div>

                        <select
                            value={inviteRole}
                            onChange={(e) =>
                                setInviteRole(e.target.value as "owner" | "viewer")
                            }
                            className="rounded-[9px] border border-[#D9E1DE] bg-white px-3 py-2 text-[13px] font-medium text-[#17211D] outline-none transition focus:border-[#007A58] focus:ring-1 focus:ring-[#007A58]"
                        >
                            <option value="viewer">Viewer (Read-Only Monitoring)</option>
                            <option value="owner">Owner (Full Controls & Settings)</option>
                        </select>

                        <button
                            type="submit"
                            disabled={inviting || !inviteEmail.trim()}
                            className="inline-flex items-center justify-center gap-1.5 rounded-[9px] bg-[#007A58] px-4 py-2 text-[12px] font-semibold text-white shadow-sm transition hover:bg-[#006649] disabled:opacity-50"
                        >
                            {inviting ? (
                                <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                                <Plus className="size-3.5" />
                            )}
                            <span>Send Invitation</span>
                        </button>
                    </div>

                    <p className="text-[11px] text-[#82938C]">
                        An invitation will be delivered to their SmartGuard inbox. Shared owners cannot remove or demote the Primary Owner.
                    </p>
                </form>
            )}

            {/* MEMBERS LIST */}
            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <h4 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#66736E]">
                        Members ({members.length})
                    </h4>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-6 text-[#82938C]">
                        <Loader2 className="size-5 animate-spin text-[#007A58]" />
                        <span className="ml-2 text-[12px]">Loading members...</span>
                    </div>
                ) : (
                    <div className="divide-y divide-[#E4EAE7] rounded-[12px] border border-[#D9E1DE] bg-white">
                        {members.map((member) => {
                            const isProcessing = processingMemberId === member.userId;

                            return (
                                <div
                                    key={member.userId}
                                    className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                                >
                                    {/* MEMBER INFO */}
                                    <div className="flex items-center gap-3">
                                        <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D9E1DE] bg-[#ECFDF7] text-[11px] font-bold text-[#007A58]">
                                            {member.avatarUrl ? (
                                                <img
                                                    src={member.avatarUrl}
                                                    alt={member.fullName}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                member.fullName.charAt(0).toUpperCase()
                                            )}
                                        </div>

                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[13px] font-semibold text-[#17211D]">
                                                    {member.fullName}
                                                </span>
                                                {member.isCurrentUser && (
                                                    <span className="rounded bg-[#F2F5F4] px-1.5 py-0.5 text-[10px] font-medium text-[#66736E]">
                                                        You
                                                    </span>
                                                )}

                                                {/* BADGE */}
                                                {member.isPrimaryOwner ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7D6] px-2 py-0.5 text-[10px] font-semibold text-[#8A6412]">
                                                        <Crown className="size-3" />
                                                        <span>Primary Owner</span>
                                                    </span>
                                                ) : member.accessRole === "owner" ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF7] px-2 py-0.5 text-[10px] font-semibold text-[#007A58]">
                                                        <ShieldCheck className="size-3" />
                                                        <span>Owner</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                                        <Eye className="size-3" />
                                                        <span>Viewer</span>
                                                    </span>
                                                )}
                                            </div>

                                            {member.email && (
                                                <p className="text-[11px] text-[#82938C]">
                                                    {member.email}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* MEMBER ACTIONS (OWNERS ONLY, CANNOT MODIFY PRIMARY OWNER) */}
                                    {isOwner && !member.isPrimaryOwner && (
                                        <div className="flex items-center gap-2 self-end sm:self-auto">
                                            {/* ROLE SELECT */}
                                            <select
                                                value={member.accessRole}
                                                disabled={isProcessing}
                                                onChange={(e) =>
                                                    handleChangeRole(
                                                        member.userId,
                                                        e.target.value as "owner" | "viewer",
                                                    )
                                                }
                                                className="rounded-[7px] border border-[#D9E1DE] bg-white px-2 py-1 text-[11px] font-medium text-[#33413C] outline-none transition focus:border-[#007A58]"
                                            >
                                                <option value="viewer">Viewer</option>
                                                <option value="owner">Owner</option>
                                            </select>

                                            {/* PRIMARY OWNERSHIP TRANSFER BUTTON (PRIMARY OWNER ONLY) */}
                                            {isPrimaryOwner && member.accessRole === "owner" && (
                                                <button
                                                    type="button"
                                                    onClick={() => setTransferTarget(member)}
                                                    disabled={isProcessing}
                                                    className="inline-flex items-center gap-1 rounded-[7px] border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[#8A6412] transition hover:bg-amber-100 disabled:opacity-50"
                                                    title="Transfer Primary Ownership"
                                                >
                                                    <Crown className="size-3" />
                                                    <span>Make Primary</span>
                                                </button>
                                            )}

                                            {/* REMOVE BUTTON */}
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveMember(member.userId)}
                                                disabled={isProcessing}
                                                className="inline-flex items-center justify-center rounded-[7px] border border-[#D9E1DE] p-1.5 text-[#82938C] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                                title="Remove member"
                                            >
                                                {isProcessing ? (
                                                    <Loader2 className="size-3.5 animate-spin" />
                                                ) : (
                                                    <UserMinus className="size-3.5" />
                                                )}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* PENDING INVITATIONS LIST */}
            {isOwner && pendingInvitations.length > 0 && (
                <div className="space-y-3">
                    <h4 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#66736E]">
                        Pending Invitations ({pendingInvitations.length})
                    </h4>

                    <div className="divide-y divide-[#E4EAE7] rounded-[12px] border border-[#D9E1DE] bg-white">
                        {pendingInvitations.map((inv) => {
                            const isCancelling = cancellingInviteId === inv.id;

                            return (
                                <div
                                    key={inv.id}
                                    className="flex items-center justify-between gap-3 p-3 text-[12px]"
                                >
                                    <div className="space-y-0.5">
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold text-[#17211D]">
                                                {inv.invitedEmail}
                                            </span>
                                            <span
                                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                    inv.requestedRole === "owner"
                                                        ? "bg-[#ECFDF7] text-[#007A58]"
                                                        : "bg-sky-50 text-sky-700"
                                                }`}
                                            >
                                                {inv.requestedRole === "owner" ? "Owner" : "Viewer"}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1 text-[11px] text-[#82938C]">
                                            <Clock className="size-3" />
                                            <span>
                                                Sent{" "}
                                                {new Date(inv.createdAt).toLocaleDateString("en-US", {
                                                    month: "short",
                                                    day: "numeric",
                                                })}
                                            </span>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleCancelInvite(inv.id)}
                                        disabled={isCancelling}
                                        className="inline-flex items-center gap-1 rounded-[7px] border border-[#D9E1DE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#66736E] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                    >
                                        {isCancelling ? (
                                            <Loader2 className="size-3 animate-spin" />
                                        ) : (
                                            <Trash2 className="size-3" />
                                        )}
                                        <span>Cancel</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* PRIMARY OWNERSHIP TRANSFER MODAL */}
            {transferTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-[16px] border border-[#D9E1DE] bg-white p-6 shadow-2xl space-y-4">
                        <div className="flex items-center gap-3 text-amber-600">
                            <div className="flex size-10 items-center justify-center rounded-full bg-amber-100">
                                <Crown className="size-5 text-[#8A6412]" />
                            </div>
                            <div>
                                <h3 className="text-[16px] font-bold text-[#17211D]">
                                    Transfer Primary Ownership
                                </h3>
                                <p className="text-[12px] text-[#66736E]">
                                    {deviceName}
                                </p>
                            </div>
                        </div>

                        <div className="rounded-[12px] border border-amber-200 bg-amber-50/70 p-3.5 text-[12px] leading-relaxed text-[#8A6412]">
                            <p className="font-semibold">
                                Are you sure you want to make {transferTarget.fullName} the Primary Owner?
                            </p>
                            <p className="mt-1">
                                You will become a Shared Owner. The new Primary Owner will hold ultimate authority over this SmartGuard device and cannot be removed by shared owners.
                            </p>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setTransferTarget(null)}
                                disabled={transferring}
                                className="rounded-[10px] border border-[#D9E1DE] bg-white px-4 py-2 text-[12px] font-semibold text-[#66736E] transition hover:bg-[#F2F5F4] disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={handleExecuteTransfer}
                                disabled={transferring}
                                className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-amber-600 px-4 py-2 text-[12px] font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50"
                            >
                                {transferring ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                    <Crown className="size-3.5" />
                                )}
                                <span>Confirm Transfer</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
