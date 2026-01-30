import { useState, useEffect } from "react";
import { useWorkspaceStore } from "../../store/workspaceStore";
import { useAuthStore } from "../../store/authStore";

interface MembersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MembersModal({ isOpen, onClose }: MembersModalProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  const {
    currentWorkspace,
    members,
    fetchMembers,
    addMember,
    removeMember,
    updateMemberRole,
  } = useWorkspaceStore();
  const { user } = useAuthStore();

  useEffect(() => {
    if (isOpen && currentWorkspace) {
      fetchMembers(currentWorkspace.id);
    }
  }, [isOpen, currentWorkspace, fetchMembers]);

  if (!isOpen || !currentWorkspace) return null;

  const isOwner = currentWorkspace.ownerId === user?.id;
  const currentMember = members.find((m) => m.userId === user?.id);
  const canManageMembers = isOwner || currentMember?.role === "admin";

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsAdding(true);

    try {
      await addMember(currentWorkspace.id, email, role);
      setEmail("");
      setRole("member");
    } catch (err: any) {
      setError(err.response?.data?.error?.message || "Failed to add member");
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm("Are you sure you want to remove this member?")) return;

    try {
      await removeMember(currentWorkspace.id, memberId);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || "Failed to remove member");
    }
  };

  const handleRoleChange = async (memberId: string, newRole: string) => {
    try {
      await updateMemberRole(currentWorkspace.id, memberId, newRole);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || "Failed to update role");
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:p-0">
        <div
          className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
          onClick={onClose}
        />

        <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full mx-auto z-10">
          <div className="px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                Workspace Members
              </h3>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              {currentWorkspace.name}
            </p>
          </div>

          <div className="px-6 py-4">
            {error && (
              <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
                {error}
                <button
                  onClick={() => setError("")}
                  className="float-right text-red-700 hover:text-red-900"
                >
                  ×
                </button>
              </div>
            )}

            {/* Add member form */}
            {canManageMembers && (
              <form onSubmit={handleAddMember} className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Add a member
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-md shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isAdding}
                    className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                  >
                    {isAdding ? "Adding..." : "Add"}
                  </button>
                </div>
              </form>
            )}

            {/* Members list */}
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-3">
                Members ({members.length})
              </h4>
              <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
                {members.map((member) => (
                  <li
                    key={member.id}
                    className="px-4 py-3 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center text-sm font-medium text-gray-600">
                        {member.user.name?.charAt(0).toUpperCase() ||
                          member.user.email.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {member.user.name}
                          {member.userId === user?.id && (
                            <span className="ml-2 text-xs text-gray-500">
                              (you)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500">
                          {member.user.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {member.role === "owner" ? (
                        <span className="px-2 py-1 text-xs font-medium text-purple-700 bg-purple-100 rounded">
                          Owner
                        </span>
                      ) : isOwner && member.userId !== user?.id ? (
                        <>
                          <select
                            value={member.role}
                            onChange={(e) =>
                              handleRoleChange(member.userId, e.target.value)
                            }
                            className="text-xs border border-gray-300 rounded px-2 py-1"
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            onClick={() => handleRemoveMember(member.userId)}
                            className="text-red-600 hover:text-red-800 text-xs"
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded ${
                            member.role === "admin"
                              ? "text-blue-700 bg-blue-100"
                              : "text-gray-700 bg-gray-100"
                          }`}
                        >
                          {member.role.charAt(0).toUpperCase() +
                            member.role.slice(1)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
