const STORAGE_KEY = "project-atelier-repos";
const SHOWCASE_PROJECTS = [
  {
    id: "showcase-crypto-factor-lab",
    owner: "local",
    name: "Crypto Factor Lab",
    headline: "Quant research dashboard for crypto factor scoring and strategy revisions",
    description:
      "A research-first crypto quant prototype with factor weighting, rebalance logic, synthetic backtesting, and a local strategy revision log. Built for model iteration and paper-trading workflows rather than blind live execution.",
    language: "JavaScript",
    stars: 1,
    updatedAt: "2026-03-20T00:00:00Z",
    repoUrl: "./crypto-factor-lab/",
    homepage: "./crypto-factor-lab/",
    topics: ["quant", "crypto", "backtest", "factor-model", "research"],
    pinned: true,
    readmeBullets: [
      "Adjust factor weights for momentum, breakout, reversion, volatility, volume, and liquidity.",
      "Run a local backtest with rebalance cadence and top-N portfolio settings.",
      "Track strategy revisions in a persistent local log for iteration history.",
    ],
    keywords: ["factor selection", "backtest", "strategy updates"],
  },
  {
    id: "showcase-rag-hr",
    owner: "Vaenix",
    name: "RAG_HR",
    headline: "HR knowledge base assistant with dynamic Markdown upload and live UI refresh",
    description:
      "A FastAPI and LangChain RAG system for company and HR knowledge bases. It supports default knowledge-base QA, Markdown upload to replace the active corpus, and synchronized UI updates for titles, prompts, example questions, and assistant identity.",
    language: "Python",
    stars: 0,
    updatedAt: "2026-03-30T05:21:08Z",
    repoUrl: "https://github.com/Vaenix/RAG_HR",
    homepage: "",
    topics: ["rag", "hr", "knowledge-base", "fastapi", "langchain"],
    pinned: true,
    readmeBullets: [
      "Builds a vector knowledge base from Markdown documents with FAISS-backed retrieval.",
      "Lets users upload and switch the active Markdown corpus directly from the web UI.",
      "Refreshes assistant identity, welcome copy, prompts, and example questions after corpus changes.",
    ],
    keywords: ["RAG pipeline", "HR assistant", "dynamic markdown"],
  },
];

const elements = {
  repoCount: document.querySelector("#repo-count"),
  primaryLanguage: document.querySelector("#primary-language"),
  featuredName: document.querySelector("#featured-name"),
  featuredDescription: document.querySelector("#featured-description"),
  featuredLanguage: document.querySelector("#featured-language"),
  featuredStars: document.querySelector("#featured-stars"),
  form: document.querySelector("#repo-form"),
  repoUrl: document.querySelector("#repo-url"),
  repoSummary: document.querySelector("#repo-summary"),
  formStatus: document.querySelector("#form-status"),
  clearProjects: document.querySelector("#clear-projects"),
  projectsGrid: document.querySelector("#projects-grid"),
  cardTemplate: document.querySelector("#project-card-template"),
};

const defaultFeatured = {
  name: "Import your first project",
  description:
    "The strongest repository becomes the lead story here, with README-derived context and quick links.",
  language: "README preview pending",
  stars: "0 stars",
};

let projects = loadProjects();

function loadProjects() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw).map(normalizeProject) : [];
  } catch (error) {
    console.error("Failed to load saved projects", error);
    return [];
  }
}

function normalizeProject(project) {
  const parsed = project.repoUrl ? parseGitHubUrl(project.repoUrl) : null;

  return {
    ...project,
    owner: project.owner || parsed?.owner || "github",
    headline: project.headline || project.name || "README preview",
    description:
      project.description ||
      project.summary ||
      "README content has not been summarized yet.",
    keywords: Array.isArray(project.keywords) ? project.keywords : [],
    readmeBullets: Array.isArray(project.readmeBullets) ? project.readmeBullets : [],
    topics: Array.isArray(project.topics) ? project.topics : [],
  };
}

function saveProjects() {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

function setStatus(message, isError = false) {
  elements.formStatus.textContent = message;
  elements.formStatus.style.color = isError ? "#ff9f9f" : "";
}

function parseGitHubUrl(input) {
  try {
    const url = new URL(input);
    if (url.hostname !== "github.com") {
      return null;
    }

    const [owner, repo] = url.pathname.split("/").filter(Boolean);
    if (!owner || !repo) {
      return null;
    }

    return {
      owner,
      repo: repo.replace(/\.git$/, ""),
    };
  } catch (error) {
    return null;
  }
}

function decodeBase64Unicode(value) {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function stripMarkdown(md) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[.*?\]\(.*?\)/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/[#_*~>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractReadmeInsights(readmeText, fallbackDescription, repoName) {
  const lines = readmeText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const heading =
    lines.find((line) => /^#{1,3}\s+/.test(line) && !line.toLowerCase().includes("license")) ||
    "";

  const paragraphs = readmeText
    .split(/\n\s*\n/)
    .map((block) => stripMarkdown(block))
    .filter((block) => block.length > 40);

  const bullets = lines
    .filter((line) => /^[-*+]\s+/.test(line))
    .map((line) => stripMarkdown(line))
    .filter((line) => line.length > 10)
    .slice(0, 3);

  const keywords = [...new Set(
    lines
      .filter((line) => /^#{1,3}\s+/.test(line))
      .map((line) => stripMarkdown(line))
      .filter((line) => line && line.toLowerCase() !== repoName.toLowerCase())
  )].slice(0, 3);

  const headline = heading ? stripMarkdown(heading) : repoName;
  const description =
    paragraphs.find((paragraph) => paragraph.toLowerCase() !== headline.toLowerCase()) ||
    fallbackDescription ||
    "README content has not been summarized yet.";

  return {
    headline,
    description: description.slice(0, 260),
    bullets,
    keywords,
  };
}

function formatUpdatedDate(value) {
  const date = new Date(value);
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function rankLanguage() {
  const counts = new Map();

  getSortedProjects().forEach((project) => {
    if (!project.language) {
      return;
    }

    counts.set(project.language, (counts.get(project.language) || 0) + 1);
  });

  const top = [...counts.entries()].sort((left, right) => right[1] - left[1])[0];
  return top ? top[0] : "None yet";
}

function hashString(input) {
  return [...input].reduce((hash, char) => hash * 31 + char.charCodeAt(0), 7);
}

function getCardPalette(project) {
  const seed = Math.abs(hashString(`${project.name}-${project.language || "stack"}`));
  const hueA = seed % 360;
  const hueB = (seed * 1.7) % 360;

  return {
    coverA: `hsla(${hueA}, 86%, 62%, 0.34)`,
    coverB: `hsla(${hueB}, 88%, 66%, 0.24)`,
  };
}

function getSortedProjects() {
  return [...SHOWCASE_PROJECTS, ...projects].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }

    return new Date(right.updatedAt) - new Date(left.updatedAt);
  });
}

function updateHero() {
  const featured = getSortedProjects()[0];
  elements.repoCount.textContent = String(getSortedProjects().length);
  elements.primaryLanguage.textContent = rankLanguage();

  if (!featured) {
    elements.featuredName.textContent = defaultFeatured.name;
    elements.featuredDescription.textContent = defaultFeatured.description;
    elements.featuredLanguage.textContent = defaultFeatured.language;
    elements.featuredStars.textContent = defaultFeatured.stars;
    return;
  }

  elements.featuredName.textContent = featured.name;
  elements.featuredDescription.textContent = featured.description;
  elements.featuredLanguage.textContent = featured.headline || featured.language || "Project spotlight";
  elements.featuredStars.textContent = `${featured.stars} stars`;
}

function renderProjects() {
  const sorted = getSortedProjects();
  elements.projectsGrid.innerHTML = "";

  if (!sorted.length) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent =
      "No projects imported yet. Add a public GitHub repository below to build your project wall.";
    elements.projectsGrid.appendChild(emptyState);
    updateHero();
    return;
  }

  sorted.forEach((project) => {
    const node = elements.cardTemplate.content.cloneNode(true);
    const card = node.querySelector(".project-card");
    const cover = node.querySelector(".project-cover");
    const language = node.querySelector(".project-language");
    const pinToggle = node.querySelector(".pin-toggle");
    const name = node.querySelector(".project-name");
    const headline = node.querySelector(".project-headline");
    const description = node.querySelector(".project-description");
    const coverKeywords = node.querySelector(".cover-keywords");
    const readmePoints = node.querySelector(".readme-points");
    const topics = node.querySelector(".topic-list");
    const stars = node.querySelector(".project-stars");
    const updated = node.querySelector(".project-updated");
    const repoLink = node.querySelector(".repo-link");
    const demoLink = node.querySelector(".demo-link");
    const editButton = node.querySelector(".edit-button");
    const deleteButton = node.querySelector(".delete-button");
    const tools = node.querySelector(".project-tools");
    const isShowcase = String(project.id).startsWith("showcase-");

    const palette = getCardPalette(project);
    cover.style.setProperty("--cover-a", palette.coverA);
    cover.style.setProperty("--cover-b", palette.coverB);

    language.textContent = project.language || "Mixed stack";
    pinToggle.textContent = project.pinned ? "Pinned" : "Pin";
    name.textContent = project.name;
    headline.textContent = project.headline || "README preview";
    description.textContent = project.description;
    stars.textContent = String(project.stars);
    updated.textContent = formatUpdatedDate(project.updatedAt);
    repoLink.href = project.repoUrl;

    if (project.homepage) {
      demoLink.href = project.homepage;
      demoLink.textContent = "Live URL";
    } else {
      demoLink.removeAttribute("href");
      demoLink.setAttribute("aria-disabled", "true");
      demoLink.textContent = "No live URL";
    }

    const coverItems = project.keywords.length
      ? project.keywords
      : [project.owner, project.language || "Project", `${project.stars} stars`];
    coverItems.slice(0, 3).forEach((keyword) => {
      const item = document.createElement("li");
      item.textContent = keyword;
      coverKeywords.appendChild(item);
    });

    const bulletItems = project.readmeBullets.length
      ? project.readmeBullets
      : ["README bullets will appear here after import."];
    bulletItems.slice(0, 3).forEach((bullet) => {
      const item = document.createElement("li");
      item.textContent = bullet;
      readmePoints.appendChild(item);
    });

    const topicItems = project.topics.length
      ? project.topics
      : ["curated", "portfolio", "github"];
    topicItems.slice(0, 5).forEach((topic) => {
      const item = document.createElement("li");
      item.textContent = topic;
      topics.appendChild(item);
    });

    if (isShowcase) {
      pinToggle.textContent = "Featured";
      tools.hidden = true;
    }

    pinToggle.addEventListener("click", () => {
      if (isShowcase) {
        return;
      }

      projects = projects.map((entry) =>
        entry.id === project.id ? { ...entry, pinned: !entry.pinned } : entry
      );
      saveProjects();
      renderProjects();
    });

    editButton.addEventListener("click", () => {
      if (isShowcase) {
        return;
      }

      const nextSummary = window.prompt("Edit project summary", project.description);
      if (!nextSummary) {
        return;
      }

      const trimmedSummary = nextSummary.trim();
      if (!trimmedSummary) {
        return;
      }

      projects = projects.map((entry) =>
        entry.id === project.id ? { ...entry, description: trimmedSummary } : entry
      );
      saveProjects();
      renderProjects();
    });

    deleteButton.addEventListener("click", () => {
      if (isShowcase) {
        return;
      }

      projects = projects.filter((entry) => entry.id !== project.id);
      saveProjects();
      renderProjects();
    });

    card.dataset.projectId = project.id;
    elements.projectsGrid.appendChild(node);
  });

  updateHero();
}

async function fetchRepository(owner, repo) {
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: {
      Accept: "application/vnd.github+json",
    },
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("Repository not found. Check the owner and repo name.");
    }

    if (response.status === 403) {
      throw new Error("GitHub API rate limit hit. Try again shortly.");
    }

    throw new Error("Could not fetch repository details from GitHub.");
  }

  return response.json();
}

async function fetchReadme(owner, repo) {
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
    headers: {
      Accept: "application/vnd.github+json",
    },
  });

  if (response.status === 404) {
    return "";
  }

  if (!response.ok) {
    throw new Error("Could not fetch the repository README.");
  }

  const payload = await response.json();
  if (!payload.content) {
    return "";
  }

  return decodeBase64Unicode(payload.content.replace(/\n/g, ""));
}

async function handleImport(event) {
  event.preventDefault();
  setStatus("Importing repository and README...");

  const parsed = parseGitHubUrl(elements.repoUrl.value.trim());
  if (!parsed) {
    setStatus("Enter a valid public GitHub repository URL.", true);
    return;
  }

  try {
    const [repo, readmeText] = await Promise.all([
      fetchRepository(parsed.owner, parsed.repo),
      fetchReadme(parsed.owner, parsed.repo),
    ]);

    const existingProject = projects.find((project) => project.id === repo.id);
    const readmeInsights = extractReadmeInsights(
      readmeText,
      repo.description || existingProject?.description || "",
      repo.name
    );

    const customSummary = elements.repoSummary.value.trim();
    const nextProject = {
      id: repo.id,
      owner: repo.owner.login,
      name: repo.name,
      headline: readmeInsights.headline,
      description:
        customSummary ||
        existingProject?.description ||
        readmeInsights.description ||
        "No summary provided yet.",
      language: repo.language,
      stars: repo.stargazers_count,
      updatedAt: repo.updated_at,
      repoUrl: repo.html_url,
      homepage: repo.homepage,
      topics: Array.isArray(repo.topics) ? repo.topics : [],
      pinned: existingProject ? existingProject.pinned : projects.length === 0,
      readmeBullets: readmeInsights.bullets,
      keywords: readmeInsights.keywords,
    };

    projects = [
      nextProject,
      ...projects.filter((project) => project.id !== nextProject.id),
    ];

    saveProjects();
    renderProjects();
    elements.form.reset();
    setStatus(`Imported ${repo.full_name}.`);
  } catch (error) {
    setStatus(error.message || "Import failed.", true);
  }
}

function clearProjects() {
  projects = [];
  saveProjects();
  renderProjects();
  setStatus("Removed all saved projects.");
}

elements.form.addEventListener("submit", handleImport);
elements.clearProjects.addEventListener("click", clearProjects);

renderProjects();
