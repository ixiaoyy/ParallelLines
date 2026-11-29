/* Run as a Snowman user script, after Birdland's original engine setup. */
(() => {
  const languageKey = "birdlandLanguage";
  const englishSources = JSON.parse(document.getElementById("birdland-english").textContent);
  const chineseSources = story.passages.map(passage => passage.source);
  const passageElement = document.getElementById("passage");
  const buttons = [...document.querySelectorAll("#birdland-language button")];
  const englishMood = window.moodtext;
  const chineseMood = ["极度低落", "非常低落", "略微低落", "正常", "高涨", "非常高涨", "🔒 非常高涨"];
  const moodNames = { SERENITY: "平静", ALACRITY: "机敏", TENACITY: "坚韧", VIGILANCE: "警觉", MELANCHOLY: "忧郁", GUILE: "诡诈" };
  const englishDescription = document.querySelector('meta[name="description"]').content;
  const originalRender = Passage.prototype.render;
  const originalSample = _.sample;
  let language = "en";
  let beforeRender;
  let samples = [];
  let previewIndex;

  $(window).on("showpassage", () => {
    beforeRender = structuredClone(story.state);
    samples = [];
  });

  // The tarot draw must stay the same when the current paragraph is rendered in the other language.
  _.sample = function (...args) {
    if (previewIndex !== undefined) return samples[previewIndex++];
    const value = originalSample.apply(this, args);
    samples.push(value);
    return value;
  };

  Passage.prototype.render = function () {
    if (previewIndex === undefined) return originalRender.call(this);
    const source = this.source;
    // The original first and last scenes clear the save only when the player enters them.
    this.source = source.replace(/localStorage\.removeItem\('birdlandautosave'\);/g, "");
    try {
      return originalRender.call(this);
    } finally {
      this.source = source;
    }
  };

  const next = window.next;
  window.next = target => language === "en" ? next(target) : next(target).replace("[[Next|", "[[继续|");

  for (const [english, chinese] of Object.entries(moodNames)) {
    const functionName = english.toLowerCase() + "link";
    const renderChoice = window[functionName];
    window[functionName] = (...args) => {
      const link = renderChoice(...args);
      return language === "en" ? link : link.replace(">" + english + "</span>", ">" + chinese + "</span>");
    };
  }

  function setLanguage(selected) {
    language = selected;
    const isChinese = language === "zh-CN";
    document.documentElement.lang = language;
    document.title = isChinese ? "BIRDLAND · 鸟之国度（中文汉化版）" : "BIRDLAND";
    document.querySelector('meta[name="description"]').content = isChinese
      ? "一部关于坠入爱河、认清自我，以及从怪异的外星鸟类怪物手中拯救整个夏令营的青春互动小说。"
      : englishDescription;
    window.moodtext = isChinese ? chineseMood : englishMood;
    const sources = isChinese ? chineseSources : englishSources;
    story.passages.forEach(passage => { passage.source = sources[passage.id]; });
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.value === language));
  }

  function renderTranslation() {
    const currentState = story.state;
    const effects = ["autosave", "setTimeout", "setdream", "setmorning", "setmidday", "setafternoon",
      "setevening", "setcard", "setblack", "setwhite", "setpink", "setmenu"];
    const originalEffects = effects.map(name => window[name]);
    for (const name of effects) window[name] = () => {};
    story.state = structuredClone(beforeRender);
    previewIndex = 0;
    try {
      const template = document.createElement("template");
      template.innerHTML = window.passage.render();
      template.content.querySelectorAll("script, p:empty").forEach(node => node.remove());
      // The original nightmare timer has already revealed this content in the live passage.
      const nightmare = template.content.getElementById("nightmare");
      if (nightmare && document.body.classList.contains("quickmorning")) {
        nightmare.replaceChildren(...template.content.getElementById("wakeup").cloneNode(true).childNodes);
      }
      return template.content;
    } finally {
      story.state = currentState;
      previewIndex = undefined;
      effects.forEach((name, index) => { window[name] = originalEffects[index]; });
    }
  }

  function nodeKey(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return String(node.nodeType);
    return [node.tagName, node.id, node.getAttribute("data-passage"), node.getAttribute("class")].join(":");
  }

  // Keep the live elements, handlers, and reveal styles used by the timed and multi-step choices.
  function updateContent(live, translated) {
    const existing = new Map();
    for (const node of live.childNodes) {
      if (node.nodeName === "SCRIPT") continue;
      const key = nodeKey(node);
      if (!existing.has(key)) existing.set(key, []);
      existing.get(key).push(node);
    }
    let cursor = live.firstChild;
    for (const newNode of translated.childNodes) {
      const previous = existing.get(nodeKey(newNode))?.shift();
      if (previous?.nodeType === Node.ELEMENT_NODE) {
        for (const attr of newNode.attributes) {
          if (attr.name !== "style" || !previous.hasAttribute("style")) previous.setAttribute(attr.name, attr.value);
        }
        updateContent(previous, newNode);
      } else if (previous) {
        if (previous.nodeValue !== newNode.nodeValue) previous.nodeValue = newNode.nodeValue;
      }
      const node = previous ?? newNode.cloneNode(true);
      if (node !== cursor) live.insertBefore(node, cursor);
      cursor = node.nextSibling;
    }
    for (const remaining of existing.values()) for (const node of remaining) node.remove();
  }

  try {
    setLanguage(localStorage.getItem(languageKey) === "zh-CN" ? "zh-CN" : "en");
  } catch {
    setLanguage("en");
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (button.value === language) return;
      const previousLanguage = language;
      setLanguage(button.value);
      try {
        updateContent(passageElement, renderTranslation());
      } catch (error) {
        setLanguage(previousLanguage);
        console.error(error);
        return;
      }
      try {
        localStorage.setItem(languageKey, language);
      } catch {
        // Browser storage can be disabled. The current page still switches languages.
      }
    });
  }
})();
