// Team (blue-slate screen 20). Only the signed-in owner is real today; inviting people isn't
// built yet, so the invite buttons are switched off and say so.
import React from "react";
import { Link2, Plus } from "lucide-react";

const ROLES = [
  ["Owner", "Everything, including billing"],
  ["Admin", "Everything except billing"],
  ["Editor", "Create, schedule and edit any post"],
  ["Contributor", "Create posts that need approval"],
  ["Guest approver", "Only review and approve posts"],
];

function initials(name) {
  return (name || "You")
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function TeamPage({ user, accounts = [] }) {
  const live = accounts.filter((a) => a.is_active !== false).length;
  return (
    <div className="db tm">
      <div className="page-head">
        <div>
          <h1>Team</h1>
          <p>Choose who can post, and whose posts need approval.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-secondary" disabled title="Coming soon">
            <Link2 size={15} />
            Copy invite link
          </button>
          <button type="button" className="btn btn-primary" disabled title="Coming soon">
            <Plus size={16} />
            Invite people
          </button>
        </div>
      </div>
      <div className="bs-grid">
        <div className="card">
          <div className="bs-ch">
            <h2>
              People <span className="bs-count">1</span>
            </h2>
          </div>
          <div className="an-table-wrap">
            <table className="an-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Channels</th>
                  <th>Needs approval</th>
                  <th>Last active</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span className="tm-person">
                      <span className="tm-av">{initials(user?.full_name)}</span>
                      <span className="db-ut">
                        <b>
                          {user?.full_name || "You"} <span className="subtle">(you)</span>
                        </b>
                        <span className="db-usub">{user?.email || user?.workspace_name || ""}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <b className="tm-role">Owner</b>
                  </td>
                  <td className="subtle">{live ? `All ${live}` : "None yet"}</td>
                  <td className="subtle">Never</td>
                  <td className="subtle">Now</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="tm-foot">Inviting teammates is coming soon. For now it’s just you.</div>
        </div>
        <div className="bs-col">
          <div className="card">
            <div className="bs-ch">
              <h2>What each role can do</h2>
            </div>
            {ROLES.map(([name, text]) => (
              <div className="tm-rolerow" key={name}>
                <b>{name}</b>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
