// Bio-link page editor opened from the studio navigation.
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ExternalLink,
  Instagram,
  Linkedin,
  Link2,
  Plus,
  Save,
  Trash2,
  Youtube,
} from "lucide-react";

const BIO_SOCIALS = [
  { id: "instagram", label: "Instagram", Icon: Instagram },
  { id: "youtube", label: "YouTube", Icon: Youtube },
  { id: "linkedin", label: "LinkedIn", Icon: Linkedin },
  { id: "website", label: "Website", Icon: ExternalLink },
];

function readProfile(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export default function BioLinkDashboard({ user, accounts = [], posts = [] }) {
  const storageKey = `socialstudio_biolink_${(user?.workspace_name || user?.full_name || "workspace").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const saved = useMemo(() => readProfile(storageKey), [storageKey]);
  const [profileName, setProfileName] = useState(
    typeof saved.profileName === "string"
      ? saved.profileName
      : user?.workspace_name || user?.full_name || "SocialCastly",
  );
  const [avatarUrl, setAvatarUrl] = useState(
    typeof saved.avatarUrl === "string" ? saved.avatarUrl : "",
  );
  const [bio, setBio] = useState(
    typeof saved.bio === "string" ? saved.bio : "A little about what we do, and where to find us.",
  );
  const [socialLinks, setSocialLinks] = useState(
    saved.socialLinks && typeof saved.socialLinks === "object" && !Array.isArray(saved.socialLinks)
      ? Object.fromEntries(
          Object.entries(saved.socialLinks).filter(([, value]) => typeof value === "string"),
        )
      : {},
  );
  const [linkCards, setLinkCards] = useState(
    Array.isArray(saved.linkCards)
      ? saved.linkCards
          .filter((item) => item && typeof item === "object" && typeof item.id === "string")
          .map((item) => ({
            id: item.id,
            postId: typeof item.postId === "string" ? item.postId : "",
            title: typeof item.title === "string" ? item.title : "Featured post",
            url: typeof item.url === "string" ? item.url : "",
          }))
      : [],
  );
  const [selectedPostId, setSelectedPostId] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [savedLabel, setSavedLabel] = useState("Saved on this device");
  const safePosts = Array.isArray(posts) ? posts.filter(Boolean) : [];
  const safeAccounts = Array.isArray(accounts) ? accounts.filter(Boolean) : [];
  const publishedPosts = useMemo(
    () => safePosts.filter((post) => post.status === "published" && post.provider_post_id),
    [safePosts],
  );

  useEffect(() => {
    const profile = { profileName, avatarUrl, bio, socialLinks, linkCards };
    try {
      localStorage.setItem(storageKey, JSON.stringify(profile));
      setSavedLabel(
        `Saved · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
      );
    } catch {
      setSavedLabel("Couldn’t save in this browser");
    }
  }, [storageKey, profileName, avatarUrl, bio, socialLinks, linkCards]);

  function addPostLink() {
    const post = publishedPosts.find((item) => item.id === selectedPostId);
    const href = targetUrl.trim();
    if (!post || !href) return;
    setLinkCards((current) => [
      ...current,
      {
        id: `${post.id}-${Date.now()}`,
        postId: post.id,
        title: post.content?.split("\n")[0]?.slice(0, 72) || "View our post",
        url: href,
      },
    ]);
    setSelectedPostId("");
    setTargetUrl("");
  }

  function updateCard(id, key, value) {
    setLinkCards((current) =>
      current.map((item) => (item.id === id ? { ...item, [key]: value } : item)),
    );
  }
  function safeUrl(value) {
    const text = typeof value === "string" ? value.trim() : "";
    return /^(https?:\/\/|mailto:)/i.test(text) ? text : text ? `https://${text}` : "#";
  }

  const shownSocials = BIO_SOCIALS.filter(
    ({ id }) => typeof socialLinks[id] === "string" && socialLinks[id].trim(),
  );
  return (
    <div className="bl">
      <div className="page-head">
        <div>
          <h1>Bio Link</h1>
          <p>One link for your Instagram, TikTok and Threads bios.</p>
        </div>
        <span className="bl-saved">
          <Save size={14} />
          {savedLabel}
        </span>
      </div>
      <div className="bl-grid">
        <section className="bs-col">
          <div className="card bl-note">
            <Link2 size={16} />
            <span>
              Your page is saved in this browser while you build it. Publishing it to a public link is coming soon,
              so visits and clicks aren’t counted yet.
            </span>
          </div>
          <div className="card">
            <div className="bs-ch">
              <h2>Links</h2>
              <span className="xs subtle">
                {linkCards.length} link{linkCards.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="bl-add">
              <select
                className="input"
                value={selectedPostId}
                onChange={(event) => setSelectedPostId(event.target.value)}
                aria-label="Published post"
              >
                <option value="">Choose a published post</option>
                {publishedPosts.map((post) => (
                  <option key={post.id} value={post.id}>
                    {(post.content || "Published post").slice(0, 60)}
                  </option>
                ))}
              </select>
              <input
                className="input"
                value={targetUrl}
                onChange={(event) => setTargetUrl(event.target.value)}
                placeholder="Where it goes (https://…)"
                aria-label="Link address"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={addPostLink}
                disabled={!selectedPostId || !targetUrl.trim()}
              >
                <Plus size={15} />
                Add link
              </button>
            </div>
            {linkCards.length ? (
              linkCards.map((item) => {
                const post = safePosts.find((entry) => entry.id === item.postId);
                const image = post?.media_urls?.[0];
                return (
                  <div className="bl-link" key={item.id}>
                    {image ? <img className="db-thumb" src={image} alt="" /> : <span className="db-thumb is-empty" />}
                    <div className="bl-link-fields">
                      <input
                        className="bl-inline strong"
                        value={item.title}
                        onChange={(event) => updateCard(item.id, "title", event.target.value)}
                        aria-label="Link title"
                      />
                      <input
                        className="bl-inline"
                        value={item.url}
                        onChange={(event) => updateCard(item.id, "url", event.target.value)}
                        aria-label="Link address"
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Remove link"
                      aria-label="Remove link"
                      onClick={() => setLinkCards((current) => current.filter((entry) => entry.id !== item.id))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="bs-na">
                <b>No links yet</b>
                <span>Pick a published post and where its button should send people.</span>
              </div>
            )}
          </div>
          <div className="card">
            <div className="bs-ch">
              <h2>Profile and look</h2>
            </div>
            <div className="bl-profile">
              <span className="bl-avatar">
                {avatarUrl ? <img src={avatarUrl} alt="" /> : (profileName || "S").slice(0, 1).toUpperCase()}
              </span>
              <div className="bl-fields">
                <label className="bl-field">
                  <span>Title</span>
                  <input className="input" value={profileName} onChange={(event) => setProfileName(event.target.value)} />
                </label>
                <label className="bl-field">
                  <span>Picture (image link)</span>
                  <input
                    className="input"
                    value={avatarUrl}
                    onChange={(event) => setAvatarUrl(event.target.value)}
                    placeholder="https://…"
                  />
                </label>
                <label className="bl-field wide">
                  <span>Bio</span>
                  <textarea
                    className="input"
                    value={bio}
                    maxLength={240}
                    rows={3}
                    onChange={(event) => setBio(event.target.value)}
                  />
                  <span className="bl-count">{bio.length}/240</span>
                </label>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="bs-ch">
              <h2>Social icons</h2>
              <span className="xs subtle">Shown under your bio</span>
            </div>
            <div className="bl-socials">
              {BIO_SOCIALS.map(({ id, label, Icon }) => (
                <label key={id} className="bl-social">
                  <Icon size={16} />
                  <span>{label}</span>
                  <input
                    value={typeof socialLinks[id] === "string" ? socialLinks[id] : ""}
                    onChange={(event) => setSocialLinks((current) => ({ ...current, [id]: event.target.value }))}
                    placeholder="Add link"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
        <aside className="card bl-preview">
          <div className="bs-ch">
            <h2>Live preview</h2>
            <span className="xs subtle">How it looks on a phone</span>
          </div>
          <div className="bl-phone-wrap">
            <div className="bl-phone">
              <div className="bl-screen">
                <span className="bl-avatar lg">
                  {avatarUrl ? <img src={avatarUrl} alt="" /> : (profileName || "S").slice(0, 1).toUpperCase()}
                </span>
                <b className="bl-name">{profileName || "Your name"}</b>
                <p className="bl-bio">{bio || "Your bio will show here."}</p>
                <div className="bl-buttons">
                  {linkCards.map((item, i) => (
                    <a
                      key={item.id}
                      href={safeUrl(item.url)}
                      target="_blank"
                      rel="noreferrer"
                      className={`bl-btn${i === 0 ? " first" : ""}`}
                    >
                      {item.title || "Featured post"}
                      <ArrowUpRight size={13} />
                    </a>
                  ))}
                  {!linkCards.length ? <span className="bl-empty">Your links show here.</span> : null}
                </div>
                {shownSocials.length ? (
                  <div className="bl-icons">
                    {shownSocials.map(({ id, label, Icon }) => (
                      <a key={id} href={safeUrl(socialLinks[id])} target="_blank" rel="noreferrer" title={label}>
                        <Icon size={15} />
                      </a>
                    ))}
                  </div>
                ) : null}
                <span className="bl-foot">{safeAccounts.length} connected channels</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
