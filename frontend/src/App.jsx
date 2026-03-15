import { useEffect, useState } from "react";
import { checkApiHealth, createShortUrl } from "./api";

const initialForm = {
  url: "",
  customAlias: "",
  title: "",
  description: "",
};

function App() {
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiStatus, setApiStatus] = useState("checking");
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    let isMounted = true;

    checkApiHealth()
      .then(() => {
        if (isMounted) {
          setApiStatus("online");
        }
      })
      .catch(() => {
        if (isMounted) {
          setApiStatus("offline");
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    setCopied(false);

    try {
      const payload = {
        url: form.url.trim(),
        customAlias: form.customAlias.trim() || undefined,
        title: form.title.trim() || undefined,
        description: form.description.trim() || undefined,
      };

      const shortUrl = await createShortUrl(payload);
      setResult(shortUrl);
      setForm((current) => ({
        ...initialForm,
        customAlias: current.customAlias,
      }));
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.shortUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(result.shortUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the short URL. Copy it manually instead.");
    }
  };

  return (
    <div className="page-shell">
      <div className="noise" aria-hidden="true" />
      <main className="layout">
        <section className="hero-card">
          <div className="hero-grid">
            <div className="hero-copy-block">
              <div className="eyebrow-row">
                <span className="eyebrow">TrimLink</span>
                <span className={`status-pill status-${apiStatus}`}>
                  API {apiStatus}
                </span>
              </div>

              <h1>Shorten links with a cleaner, faster sharing flow.</h1>
              <p className="hero-copy">
                Drop in any long URL and get back a compact link instantly, with
                optional aliasing and metadata when you need more control.
              </p>

              <div className="hero-highlights">
                <span>Fast link creation</span>
                <span>Custom alias support</span>
                <span>Direct API integration</span>
              </div>
            </div>

            <div className="form-shell">
              <form className="shortener-form" onSubmit={handleSubmit}>
                <label className="field field-main">
                  <span>Long URL</span>
                  <input
                    type="url"
                    name="url"
                    placeholder="https://example.com/articles/very/long/link"
                    value={form.url}
                    onChange={handleChange}
                    required
                  />
                </label>

                <button
                  type="button"
                  className="details-toggle"
                  onClick={() => setShowDetails((current) => !current)}
                >
                  {showDetails ? "Hide optional fields" : "Add optional fields"}
                </button>

                {showDetails ? (
                  <div className="details-grid">
                    <label className="field">
                      <span>Custom alias</span>
                      <input
                        type="text"
                        name="customAlias"
                        placeholder="launch-campaign"
                        value={form.customAlias}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="field">
                      <span>Title</span>
                      <input
                        type="text"
                        name="title"
                        placeholder="Spring launch page"
                        value={form.title}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="field field-wide">
                      <span>Description</span>
                      <textarea
                        name="description"
                        placeholder="Optional internal note or context for this link"
                        rows="4"
                        value={form.description}
                        onChange={handleChange}
                      />
                    </label>
                  </div>
                ) : null}

                <div className="action-row">
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Creating..." : "Create short URL"}
                  </button>
                </div>
              </form>

              {error ? (
                <div className="message error-message">{error}</div>
              ) : null}

              {result ? (
                <section className="result-card" aria-live="polite">
                  <div className="result-top">
                    <div>
                      <p className="result-label">Short URL</p>
                      <a
                        href={result.shortUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {result.shortUrl}
                      </a>
                    </div>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={handleCopy}
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>

                  <div className="result-meta">
                    <div>
                      <span>Original</span>
                      <strong>{result.originalUrl}</strong>
                    </div>
                    <div>
                      <span>Code</span>
                      <strong>{result.customAlias || result.shortCode}</strong>
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
