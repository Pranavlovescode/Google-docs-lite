import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useAuthStore } from '../../store/authStore';

export function WorkspaceSetup() {
  const [step, setStep] = useState<'create' | 'invite'>('create');
  const [workspaceName, setWorkspaceName] = useState('');
  const [collaboratorEmail, setCollaboratorEmail] = useState('');
  const [collaborators, setCollaborators] = useState<{ email: string; role: string }[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [createdWorkspace, setCreatedWorkspace] = useState<{ id: string; name: string } | null>(null);
  
  const { createWorkspace, addMember, selectWorkspace } = useWorkspaceStore();
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const workspace = await createWorkspace(workspaceName);
      setCreatedWorkspace(workspace);
      setStep('invite');
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to create workspace');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddCollaborator = async () => {
    if (!collaboratorEmail) return;
    
    setError('');
    
    // Check if already added
    if (collaborators.find((c) => c.email === collaboratorEmail)) {
      setError('This email is already added');
      return;
    }

    // Don't allow adding yourself
    if (collaboratorEmail === user?.email) {
      setError('You are already the owner of this workspace');
      return;
    }

    setCollaborators([...collaborators, { email: collaboratorEmail, role: 'member' }]);
    setCollaboratorEmail('');
  };

  const handleRemoveCollaborator = (email: string) => {
    setCollaborators(collaborators.filter((c) => c.email !== email));
  };

  const handleChangeRole = (email: string, role: string) => {
    setCollaborators(
      collaborators.map((c) => (c.email === email ? { ...c, role } : c))
    );
  };

  const handleFinish = async () => {
    if (!createdWorkspace) return;
    
    setIsLoading(true);
    setError('');

    try {
      // Add all collaborators
      for (const collab of collaborators) {
        try {
          await addMember(createdWorkspace.id, collab.email, collab.role);
        } catch (err: any) {
          console.error(`Failed to add ${collab.email}:`, err);
          // Continue with other collaborators
        }
      }

      // Select the workspace and navigate to documents
      await selectWorkspace(createdWorkspace.id);
      navigate('/documents');
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to complete setup');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkipInvite = async () => {
    if (!createdWorkspace) return;
    
    try {
      await selectWorkspace(createdWorkspace.id);
      navigate('/documents');
    } catch (err) {
      console.error('Failed to select workspace:', err);
      navigate('/documents');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto">
        {/* Progress indicator */}
        <div className="mb-8">
          <div className="flex items-center justify-center">
            <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
              step === 'create' ? 'bg-blue-600 text-white' : 'bg-green-500 text-white'
            }`}>
              {step === 'invite' ? '✓' : '1'}
            </div>
            <div className={`w-20 h-1 mx-2 ${step === 'invite' ? 'bg-green-500' : 'bg-gray-300'}`} />
            <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
              step === 'invite' ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600'
            }`}>
              2
            </div>
          </div>
          <div className="flex justify-between mt-2 text-sm">
            <span className="text-gray-600">Create Workspace</span>
            <span className="text-gray-600">Invite Team</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-8">
          {step === 'create' ? (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Welcome! Let's create your workspace
              </h2>
              <p className="text-gray-600 mb-6">
                A workspace is where you and your team will collaborate on documents.
              </p>

              <form onSubmit={handleCreateWorkspace}>
                {error && (
                  <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                    {error}
                  </div>
                )}

                <div className="mb-6">
                  <label htmlFor="workspaceName" className="block text-sm font-medium text-gray-700 mb-2">
                    Workspace Name
                  </label>
                  <input
                    id="workspaceName"
                    type="text"
                    required
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="e.g., My Team, Project Alpha"
                    className="w-full px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !workspaceName}
                  className="w-full py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? 'Creating...' : 'Create Workspace'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Invite your team
              </h2>
              <p className="text-gray-600 mb-6">
                Add collaborators to <span className="font-medium">{createdWorkspace?.name}</span>. 
                You can always add more people later.
              </p>

              {error && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                  {error}
                </div>
              )}

              <div className="mb-4">
                <label htmlFor="collaboratorEmail" className="block text-sm font-medium text-gray-700 mb-2">
                  Email Address
                </label>
                <div className="flex gap-2">
                  <input
                    id="collaboratorEmail"
                    type="email"
                    value={collaboratorEmail}
                    onChange={(e) => setCollaboratorEmail(e.target.value)}
                    placeholder="colleague@example.com"
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCollaborator();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddCollaborator}
                    disabled={!collaboratorEmail}
                    className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Collaborators list */}
              {collaborators.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-gray-700 mb-2">
                    Collaborators ({collaborators.length})
                  </h3>
                  <ul className="border border-gray-200 rounded-md divide-y divide-gray-200">
                    {collaborators.map((collab) => (
                      <li key={collab.email} className="px-4 py-3 flex items-center justify-between">
                        <span className="text-sm text-gray-900">{collab.email}</span>
                        <div className="flex items-center gap-2">
                          <select
                            value={collab.role}
                            onChange={(e) => handleChangeRole(collab.email, e.target.value)}
                            className="text-sm border border-gray-300 rounded px-2 py-1"
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            onClick={() => handleRemoveCollaborator(collab.email)}
                            className="text-red-600 hover:text-red-800 text-sm"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleSkipInvite}
                  className="flex-1 py-3 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={isLoading}
                  className="flex-1 py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                >
                  {isLoading ? 'Finishing...' : collaborators.length > 0 ? 'Invite & Continue' : 'Continue'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
