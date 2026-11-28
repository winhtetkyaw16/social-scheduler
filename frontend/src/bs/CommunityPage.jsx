// Community (blue-slate screen 23). There is no community backend yet, so every list shows a
// calm "not open yet" state instead of made-up topics, sessions or helpers.
import React, { useState } from "react";
import { CalendarDays, ChevronDown, MessagesSquare, Plus, Search, Users } from "lucide-react";

const TABS = ["Popular", "New", "Questions", "Ideas", "Announcements"];

export default function CommunityPage() {
  const [tab, setTab] = useState("Popular");
  return (
    <section className="cm">
      <div className="page-head">
        <div>
          <h1>Community</h1>
          <p>Tips, questions, and ideas from people who use SocialCastly.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <label className="cm-search" aria-disabled="true">
            <Search size={14} />
            <input placeholder="Search the community" disabled aria-label="Search the community" />
          </label>
          <button type="button" className="btn btn-primary" disabled title="The community isn’t open yet">
            <Plus size={16} />
            New topic
          </button>
        </div>
      </div>
      <div className="cm-bar">
        <div className="bs-seg">
          {TABS.map((t) => (
            <button type="button" key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-secondary" disabled>
          This month
          <ChevronDown size={14} />
        </button>
      </div>
      <div className="bs-grid">
        <div className="card">
          <div className="bs-na cm-empty">
            <MessagesSquare size={28} strokeWidth={1.5} />
            <b>The community isn’t open yet</b>
            <span>
              When it opens, you’ll find questions, ideas and tips from other SocialCastly users here.
              Nothing to do for now.
            </span>
          </div>
        </div>
        <div className="bs-col">
          <div className="card">
            <div className="bs-ch">
              <h2>Live sessions</h2>
            </div>
            <div className="bs-na">
              <CalendarDays size={20} strokeWidth={1.5} />
              <b>No sessions planned</b>
              <span>Not available yet.</span>
            </div>
          </div>
          <div className="card">
            <div className="bs-ch">
              <h2>Top helpers this month</h2>
            </div>
            <div className="bs-na">
              <Users size={20} strokeWidth={1.5} />
              <b>Not available</b>
              <span>Helpers show up once people start answering questions.</span>
            </div>
          </div>
          <div className="card cm-rules">
            <h2>Be kind and stay on topic</h2>
            <p>Share what worked for you, credit others, and keep customer details private.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
