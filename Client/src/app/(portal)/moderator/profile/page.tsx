"use client";

import { useAuth } from "@/providers/auth-provider";
import { WorkspaceHeading } from "@/components/admin-workspace";

export default function ProfilePage() {
  const { user } = useAuth();
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Moderator";

  return (
    <>
      <WorkspaceHeading
        eyebrow="Account"
        title="Profile and security"
        description="Review the account identity associated with your moderator session."
      />
      <section className="workspace-panel moderator-profile-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Account details</h2>
            <p>Information returned by your authenticated session.</p>
          </div>
        </div>
        <dl className="workspace-definition-list">
          <div>
            <dt>Name</dt>
            <dd>{displayName}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user?.email ?? "Not provided"}</dd>
          </div>
          <div>
            <dt>Account ID</dt>
            <dd>{user?.id ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Workspace role</dt>
            <dd>Moderator</dd>
          </div>
        </dl>
      </section>
      <section className="workspace-panel moderator-profile-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Session security</h2>
            <p>
              Use the sidebar controls to end this session or sign out all
              devices.
            </p>
          </div>
        </div>
        <div className="moderator-security-note">
          <p>
            Multi-factor verification is part of the sign-in flow when required
            for your account. Never share verification or recovery codes.
          </p>
        </div>
      </section>
    </>
  );
}
