// target languages – names fixed, versions will come from Piston
const BASE_LANGS = [
  {
    id: "python",
    displayName: "Python 3",
    pistonLanguage: "python",
    pistonRuntime: undefined,
    filename: "main.py",
    monaco: "python",
    template: `def main():
    print("Hello, world!")

if __name__ == "__main__":
    main()
`
  },
  {
    id: "javascript",
    displayName: "Node.js (JavaScript)",
    pistonLanguage: "javascript",
    pistonRuntime: "node", // prefer node, not deno
    filename: "main.js",
    monaco: "javascript",
    template: `console.log("Hello, world!");`
  },
  {
    id: "csharp",
    displayName: "C#",
    pistonLanguage: "csharp",
    pistonRuntime: undefined,
    filename: "Program.cs",
    monaco: "csharp",
    template: `using System;

public class Program
{
    public static void Main(string[] args)
    {
        Console.WriteLine("Hello, world!");
    }
}
`
  },
  {
    id: "java",
    displayName: "Java",
    pistonLanguage: "java",
    pistonRuntime: undefined,
    filename: "Main.java",
    monaco: "java",
    template: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, world!");
    }
}
`
  },
  {
    id: "go",
    displayName: "Go",
    pistonLanguage: "go",
    pistonRuntime: undefined,
    filename: "main.go",
    monaco: "go",
    template: `package main

import "fmt"

func main() {
    fmt.Println("Hello, world!")
}
`
  },
  {
    id: "c",
    displayName: "C (GCC)",
    pistonLanguage: "c",
    pistonRuntime: "gcc",
    filename: "main.c",
    monaco: "c",
    template: `#include <stdio.h>

int main(void) {
    printf("Hello, world!\\n");
    return 0;
}
`
  },
  {
    id: "cpp",
    displayName: "C++ (GCC)",
    pistonLanguage: "c++", // piston name
    pistonRuntime: "gcc",
    filename: "main.cpp",
    monaco: "cpp",
    template: `#include <iostream>

int main() {
    std::cout << "Hello, world!" << std::endl;
    return 0;
}
`
  },
  {
    id: "sql",
    displayName: "SQL (SQLite)",
    pistonLanguage: "sqlite3",
    pistonRuntime: undefined,
    filename: "main.sql",
    monaco: "sql",
    template: `-- Basic SQL example (SQLite)
SELECT 1 + 1 AS result;
`
  }
]

let LANGUAGES = []

const runBtn = document.getElementById("run")
const runLabel = document.getElementById("run-label")
const runSpinner = document.getElementById("run-spinner")
const languageSelect = document.getElementById("language")
const stdinEl = document.getElementById("stdin")
const outputEl = document.getElementById("output")
const stderrEl = document.getElementById("stderr")
const metaEl = document.getElementById("meta")
const exitCodeEl = document.getElementById("exit-code")
const statusText = document.getElementById("status-text")
const statusDot = document.getElementById("status-dot")
const errorAlert = document.getElementById("error-alert")
const errorMessage = document.getElementById("error-message")
const errorClose = document.getElementById("error-close")

let editor = null
let lastRunTime = 0
const MIN_INTERVAL_MS = 1000

runBtn.disabled = true

function setStatus(state, text) {
  statusText.textContent = text

  if (state === "idle") statusDot.className = "h-2 w-2 rounded-full bg-slate-400"
  if (state === "running") statusDot.className = "h-2 w-2 rounded-full bg-amber-400 animate-pulse"
  if (state === "ok") statusDot.className = "h-2 w-2 rounded-full bg-emerald-500"
  if (state === "error") statusDot.className = "h-2 w-2 rounded-full bg-red-500"
}

function setLoading(isLoading) {
  runBtn.disabled = isLoading
  if (isLoading) {
    runSpinner.classList.remove("hidden")
    runLabel.textContent = "Running..."
    setStatus("running", "Running")
  } else {
    runSpinner.classList.add("hidden")
    runLabel.textContent = "Run code"
  }
}

function showError(message) {
  errorMessage.textContent = message
  errorAlert.classList.remove("hidden")
  setStatus("error", "Error")
}

function clearError() {
  errorAlert.classList.add("hidden")
  errorMessage.textContent = ""
}

function clearOutput() {
  outputEl.textContent = ""
  stderrEl.textContent = ""
  metaEl.textContent = ""
  exitCodeEl.textContent = "–"
}

function currentLang() {
  const id = languageSelect.value
  return LANGUAGES.find(x => x.id === id) || LANGUAGES[0]
}

function populateLanguages() {
  languageSelect.innerHTML = ""
  LANGUAGES.forEach((lang, i) => {
    const opt = document.createElement("option")
    opt.value = lang.id
    opt.textContent = `${lang.displayName} (${lang.version || "?"})`
    if (i === 0) opt.selected = true
    languageSelect.appendChild(opt)
  })
}

function buildLanguagesFromRuntimes(runtimes) {
  LANGUAGES = BASE_LANGS.map(base => {
    const matches = runtimes.filter(r => r.language === base.pistonLanguage)
    let runtime = null

    if (base.pistonRuntime) {
      runtime = matches.find(r => r.runtime === base.pistonRuntime) || matches[0]
    } else {
      runtime = matches[0]
    }

    const version = runtime ? runtime.version : null

    return {
      ...base,
      version
    }
  })
}

function initMonaco(initialLang) {
  return new Promise(resolve => {
    require.config({
      paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.50.0/min/vs" }
    })

    require(["vs/editor/editor.main"], function () {
      editor = monaco.editor.create(document.getElementById("editor"), {
        value: initialLang.template,
        language: initialLang.monaco,
        theme: "vs",
        automaticLayout: true,
        fontSize: 13,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        insertSpaces: true
      })

      // Ctrl+Enter to run
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => execute())

      resolve()
    })
  })
}

async function loadRuntimesAndInit() {
  setStatus("running", "Loading runtimes...")
  runBtn.disabled = true

  try {
    const resp = await fetch("https://emkc.org/api/v2/piston/runtimes")
    const runtimes = await resp.json()

    buildLanguagesFromRuntimes(runtimes)
    populateLanguages()

    const firstLang = currentLang()
    await initMonaco(firstLang)

    setStatus("idle", "Idle")
    runBtn.disabled = false
  } catch (e) {
    showError("Failed to load runtimes or initialize editor.")
  }
}

async function execute() {
  clearError()

  const now = Date.now()
  if (now - lastRunTime < MIN_INTERVAL_MS) {
    showError("Wait 1 second between runs.")
    return
  }
  lastRunTime = now

  clearOutput()

  const lang = currentLang()
  if (!lang) {
    showError("No language selected.")
    return
  }

  const code = editor ? editor.getValue() : ""
  const stdin = stdinEl.value || ""

  if (!code.trim()) {
    showError("Source code is empty.")
    return
  }

  setLoading(true)

  try {
    const resp = await fetch("https://emkc.org/api/v2/piston/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: lang.pistonLanguage,
        version: lang.version,
        files: [{ name: lang.filename, content: code }],
        stdin
      })
    })

    let data = null
    try {
      data = await resp.json()
    } catch {
      showError("Failed to parse API response.")
      return
    }

    if (!resp.ok) {
      const msg = data?.message || data?.error || data?.detail || "Execution API returned an error."
      showError(msg)
      stderrEl.textContent = msg
      metaEl.textContent = JSON.stringify(data, null, 2)
      return
    }

    const run = data.run || {}
    outputEl.textContent = run.output || ""
    stderrEl.textContent = run.stderr || ""
    exitCodeEl.textContent = typeof run.code === "number" ? String(run.code) : "–"

    metaEl.textContent = JSON.stringify(
      {
        language: lang.pistonLanguage,
        version: lang.version,
        code: run.code,
        signal: run.signal,
        runtime: run.runtime
      },
      null,
      2
    )

    if (run.code === 0) setStatus("ok", "Success")
    else setStatus("error", `Exit code ${run.code}`)
  } catch (e) {
    showError(e?.message || "Network error.")
  } finally {
    setLoading(false)
  }
}

runBtn.addEventListener("click", execute)
errorClose.addEventListener("click", clearError)

languageSelect.addEventListener("change", () => {
  const lang = currentLang()
  if (!editor || !lang) return
  editor.setValue(lang.template)
  monaco.editor.setModelLanguage(editor.getModel(), lang.monaco || "plaintext")
})

setStatus("idle", "Idle")
loadRuntimesAndInit()
