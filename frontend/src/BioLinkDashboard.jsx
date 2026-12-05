import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Edit3,
  ExternalLink,
  Film,
  Instagram,
  Linkedin,
  Link2,
  Plus,
  Save,
  Smartphone,
  Trash2,
  UserRound,
  Youtube,
} from "lucide-react";
import { cardMedia } from "./bs/dayDialogModel.js";

const BIO_SOCIALS = [
  { id: "instagram", label: "Instagram", Icon: Instagram },
  { id: "youtube", label: "YouTube", Icon: Youtube },
  { id: "linkedin", label: "LinkedIn", Icon: Linkedin },
  { id: "website", label: "Website", Icon: ExternalLink },
];

function readDraft(key, defaultName) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    saved = {};
  }
  return {
    profileName: typeof saved?.profileName === "string" ? saved.profileName : defaultName,
    avatarUrl: typeof saved?.avatarUrl === "string" ? saved.avatarUrl : "",
    bio: typeof saved?.bio === "string" ? saved.bio : "",
    socialLinks: Object.fromEntries(
      BIO_SOCIALS.flatMap(({ id }) => {
        const value = saved?.socialLinks?.[id];
        return typeof value === "string" ? [[id, value]] : [];
      }),
    ),
    linkCards: Array.isArray(saved?.linkCards)
      ? saved.linkCards
          .filter((item) => typeof item?.id === "string")
          .map((item) => ({
            id: item.id,
            postId: typeof item.postId === "string" ? item.postId : "",
            title: typeof item.title === "string" ? item.title : "Featured post",
            url: typeof item.url === "string" ? item.url : "",
          }))
      : [],
  };
}

function linkAddress(value, { allowEmail = false } = {}) {
  const address = value.trim();
  if (!address || /\s/.test(address)) return "";
  if (allowEmail && /^mailto:[^@]+@[^@]+$/i.test(address)) return address;

  const hasProtocol = /^https?:\/\//i.test(address);
  if (!hasProtocol && !/^(?:[^:/?#]+\.)+[^:/?#]+/.test(address)) return "";

  try {
    const url = new URL(hasProtocol ? address : "https://" + address);
    return url.hostname && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

function Avatar({ name, url, large }) {
  const [failed, setFailed] = useState(false);
  const address = url.trim();
  const source = /^(\/(?!\/)|data:image\/)/i.test(address) ? address : linkAddress(address);
  const initial = Array.from(name.trim())[0]?.toUpperCase() || "S";

  return (
    <span className={large ? "bl-avatar is-large" : "bl-avatar"} aria-hidden="true">
      {source && !failed ? <img src={source} alt="" onError={() => setFailed(true)} /> : initial}
    </span>
  );
}

function AddLinkForm({ posts, onAdd, onCancel }) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [postId, setPostId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const titleRef = useRef(null);
  const urlRef = useRef(null);
  const validUrl = linkAddress(url, { allowEmail: true });
  const titleError = submitted && !title.trim();
  const urlError = submitted && !validUrl;

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function selectPost(event) {
    const selected = posts.find((post) => post.id === event.target.value);
    setPostId(event.target.value);
    if (!title.trim() && selected) {
      setTitle(selected.content?.split("\n")[0]?.trim().slice(0, 72) || "View our post");
    }
  }

  function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    if (!title.trim()) {
      titleRef.current?.focus();
      return;
    }
    if (!validUrl) {
      urlRef.current?.focus();
      return;
    }
    onAdd({ id: crypto.randomUUID(), title: title.trim(), url: validUrl, postId });
  }

  return (
    <form className="bl-add" onSubmit={submit} noValidate>
      <div className="bl-field-grid">
        <label className="bl-field">
          <span>Link label</span>
          <input
            ref={titleRef}
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Shop our collection"
            required
            aria-invalid={titleError || undefined}
            aria-describedby={titleError ? "bl-title-error" : undefined}
          />
          {titleError && <span id="bl-title-error" className="bl-error">Enter a label for this link.</span>}
        </label>
        <label className="bl-field">
          <span>Destination URL</span>
          <input
            ref={urlRef}
            className="input"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com"
            required
            aria-invalid={urlError || undefined}
            aria-describedby={urlError ? "bl-url-error" : undefined}
          />
          {urlError && <span id="bl-url-error" className="bl-error">Enter a valid link.</span>}
        </label>
      </div>
      {!!posts.length && (
        <label className="bl-field">
          <span>Attach a published post <small>Optional</small></span>
          <select className="input" value={postId} onChange={selectPost}>
            <option value="">No post attached</option>
            {posts.map((post) => (
              <option key={post.id} value={post.id}>{(post.content || "Published post").slice(0, 72)}</option>
            ))}
          </select>
        </label>
      )}
      <div className="bl-add-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary">Add link</button>
      </div>
    </form>
  );
}

function LinkRow({ link, post, onChange, onRemove }) {
  const media = cardMedia(post);
  const [urlTouched, setUrlTouched] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const urlError = urlTouched && !linkAddress(link.url, { allowEmail: true });

  return (
    <li className="bl-link">
      <span className="bl-thumbnail" aria-hidden="true">
        {media && !media.video && !imageFailed ? (
          <img src={media.url} alt="" onError={() => setImageFailed(true)} />
        ) : media?.video ? <Film size={18} /> : <Link2 size={18} />}
      </span>
      <div className="bl-field-grid">
        <label className="bl-field">
          <span>Link label</span>
          <input
            className="input"
            value={link.title}
            onChange={(event) => onChange("title", event.target.value)}
          />
        </label>
        <label className="bl-field">
          <span>Destination URL</span>
          <input
            className="input"
            inputMode="url"
            value={link.url}
            onChange={(event) => onChange("url", event.target.value)}
            onBlur={() => setUrlTouched(true)}
            aria-invalid={urlError || undefined}
            aria-describedby={urlError ? "bl-error-" + link.id : undefined}
          />
          {urlError && <span id={"bl-error-" + link.id} className="bl-error">Enter a valid link.</span>}
        </label>
      </div>
      <button
        type="button"
        className="btn btn-ghost bl-remove"
        aria-label={"Remove " + (link.title.trim() || "link")}
        onClick={onRemove}
      >
        <Trash2 size={16} />
      </button>
    </li>
  );
}

function BioLinkEditor({ storageKey, defaultName, posts }) {
  const [draft, setDraft] = useState(() => readDraft(storageKey, defaultName));
  const [saveFailed, setSaveFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const editorRef = useRef(null);
  const previewRef = useRef(null);
  const addRef = useRef(null);
  const restoreAddFocus = useRef(false);
  const { profileName, avatarUrl, bio, socialLinks, linkCards } = draft;
  const publishedPosts = posts.filter((post) => post?.status === "published" && post.provider_post_id);
  const previewLinks = linkCards
    .map((link) => ({ ...link, href: linkAddress(link.url, { allowEmail: true }) }))
    .filter((link) => link.title.trim() && link.href);
  const previewSocials = BIO_SOCIALS
    .map((social) => ({ ...social, href: linkAddress(socialLinks[social.id] || "") }))
    .filter((social) => social.href);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [storageKey, draft]);

  useEffect(() => {
    if (!adding && restoreAddFocus.current) {
      addRef.current?.focus({ preventScroll: true });
      restoreAddFocus.current = false;
    }
  }, [adding]);

  function updateProfile(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function updateLinks(update) {
    setDraft((current) => ({ ...current, linkCards: update(current.linkCards) }));
  }

  function closeAddForm() {
    restoreAddFocus.current = true;
    setAdding(false);
  }

  function jumpTo(ref) {
    ref.current?.scrollIntoView({ block: "start" });
    ref.current?.focus({ preventScroll: true });
  }

  return (
    <div className="bl">
      <div className="page-head bl-head">
        <div>
          <h1 ref={editorRef} tabIndex={-1}>Bio Link</h1>
          <p>Build a page for your profile and links.</p>
        </div>
        <div className="bl-head-actions">
          <span className="bl-draft-status" role="status">
            <span className="bl-draft-label">Draft</span>
            <span className={saveFailed ? "bl-saved bl-error" : "bl-saved"}>
              <Save size={14} aria-hidden="true" />
              {saveFailed ? "Couldn’t save in this browser" : "Saved in this browser"}
            </span>
          </span>
          <button type="button" className="btn btn-secondary bl-preview-jump" onClick={() => jumpTo(previewRef)}>
            <Smartphone size={16} /> Preview
          </button>
        </div>
      </div>
      <div className="bl-grid">
        <div className="bl-editor">
          <section className="card bl-card" aria-labelledby="bl-profile">
            <header className="bl-card-head">
              <span className="bl-section-icon"><UserRound size={18} /></span>
              <div>
                <h2 id="bl-profile">Profile</h2>
                <p>Introduce yourself or your brand.</p>
              </div>
            </header>
            <div className="bl-card-body bl-profile">
              <Avatar key={avatarUrl} name={profileName} url={avatarUrl} />
              <div className="bl-field-grid">
                <label className="bl-field">
                  <span>Display name</span>
                  <input className="input" name="profileName" value={profileName} onChange={updateProfile} />
                </label>
                <label className="bl-field">
                  <span>Profile photo URL <small>Optional</small></span>
                  <input
                    className="input"
                    name="avatarUrl"
                    inputMode="url"
                    value={avatarUrl}
                    onChange={updateProfile}
                    placeholder="https://…"
                  />
                </label>
                <label className="bl-field bl-wide">
                  <span>Bio <small>Optional</small></span>
                  <textarea
                    className="input"
                    name="bio"
                    value={bio}
                    onChange={updateProfile}
                    maxLength={240}
                    placeholder="Tell visitors a little about yourself."
                    rows={3}
                  />
                  <span className="bl-count">{bio.length}/240</span>
                </label>
              </div>
            </div>
          </section>
          <section className="card bl-card" aria-labelledby="bl-links">
            <header className="bl-card-head">
              <span className="bl-section-icon"><Link2 size={18} /></span>
              <div>
                <h2 id="bl-links">Links</h2>
                <p>Give visitors a place to go next.</p>
              </div>
              {!adding && (
                <button ref={addRef} type="button" className="btn btn-primary bl-head-button" onClick={() => setAdding(true)}>
                  <Plus size={16} /> Add link
                </button>
              )}
            </header>
            <div className="bl-card-body bl-links-body">
              {adding && (
                <AddLinkForm
                  posts={publishedPosts}
                  onCancel={closeAddForm}
                  onAdd={(link) => {
                    updateLinks((current) => [...current, link]);
                    closeAddForm();
                  }}
                />
              )}
              {!!linkCards.length && (
                <ul className="bl-link-list">
                  {linkCards.map((link) => (
                    <LinkRow
                      key={link.id}
                      link={link}
                      post={posts.find((post) => post?.id === link.postId)}
                      onChange={(field, value) => updateLinks((current) => current.map((item) =>
                        item.id === link.id ? { ...item, [field]: value } : item
                      ))}
                      onRemove={() => updateLinks((current) => current.filter((item) => item.id !== link.id))}
                    />
                  ))}
                </ul>
              )}
              {!linkCards.length && !adding && <p className="bl-links-empty">No links yet.</p>}
            </div>
          </section>
          <section className="card bl-card" aria-labelledby="bl-socials">
            <header className="bl-card-head">
              <span className="bl-section-icon"><ExternalLink size={18} /></span>
              <div>
                <h2 id="bl-socials">Social profiles</h2>
                <p>Add the profiles you want to show below your links.</p>
              </div>
            </header>
            <div className="bl-card-body bl-field-grid">
              {BIO_SOCIALS.map(({ id, label, Icon }) => (
                <label key={id} className="bl-field">
                  <span className="bl-social-label"><Icon size={15} /> {label}</span>
                  <input
                    className="input"
                    inputMode="url"
                    value={socialLinks[id] || ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDraft((current) => ({ ...current, socialLinks: { ...current.socialLinks, [id]: value } }));
                    }}
                    placeholder="https://…"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
        <aside className="card bl-card bl-preview" aria-labelledby="bl-preview">
          <header className="bl-card-head">
            <span className="bl-section-icon"><Smartphone size={18} /></span>
            <h2 ref={previewRef} id="bl-preview" tabIndex={-1}>Live preview</h2>
            <button type="button" className="btn btn-secondary bl-preview-jump bl-head-button" onClick={() => jumpTo(editorRef)}>
              <Edit3 size={15} /> Back to edit
            </button>
          </header>
          <div className="bl-phone-wrap">
            <div className="bl-phone">
              <div className="bl-screen">
                <Avatar key={avatarUrl} name={profileName} url={avatarUrl} large />
                <strong className="bl-name">{profileName.trim() || "Your name"}</strong>
                {bio.trim() && <p className="bl-bio">{bio}</p>}
                <div className="bl-buttons">
                  {previewLinks.map((link) => (
                    <a key={link.id} href={link.href} target="_blank" rel="noreferrer" className="bl-btn">
                      <span>{link.title}</span><ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  ))}
                  {!previewLinks.length && <span className="bl-preview-empty">Your links will appear here.</span>}
                </div>
                {!!previewSocials.length && (
                  <div className="bl-icons">
                    {previewSocials.map(({ id, label, Icon, href }) => (
                      <a key={id} href={href} target="_blank" rel="noreferrer" aria-label={label}>
                        <Icon size={16} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function BioLinkDashboard({ user, posts = [] }) {
  const defaultName = user?.workspace_name || user?.full_name || "SocialCastly";
  const owner = user?.workspace_name || user?.full_name || "workspace";
  const storageKey = "socialstudio_biolink_" + owner.toLowerCase().replace(/[^a-z0-9]+/g, "_");

  return (
    <BioLinkEditor
      key={storageKey}
      storageKey={storageKey}
      defaultName={defaultName}
      posts={Array.isArray(posts) ? posts : []}
    />
  );
}
