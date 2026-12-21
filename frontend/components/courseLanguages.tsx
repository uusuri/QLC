import type { SubmissionLanguage } from "@/types";

export const COURSE_LANGUAGES: { id: SubmissionLanguage; label: string; monaco: string; file: string; starter: string }[] = [
  { id: "CPP23", label: "C++", monaco: "cpp", file: "main.cpp", starter: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n" },
  { id: "JAVA21", label: "Java", monaco: "java", file: "Main.java", starter: "public class Main {\n    public static void main(String[] args) {\n        \n    }\n}\n" },
  { id: "PYTHON312", label: "Python 3.12 (CPython)", monaco: "python", file: "main.py", starter: "import sys\n\ndef main():\n    pass\n\nif __name__ == \"__main__\":\n    main()\n" },
  { id: "PYPY312", label: "PyPy 3.12", monaco: "python", file: "main.py", starter: "import sys\n\ndef main():\n    pass\n\nif __name__ == \"__main__\":\n    main()\n" },
  { id: "JAVASCRIPT_ES2022", label: "JavaScript", monaco: "javascript", file: "main.js", starter: "const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\n\n" },
  { id: "TYPESCRIPT5", label: "TypeScript", monaco: "typescript", file: "main.ts", starter: "import * as fs from 'fs';\nconst input: string = fs.readFileSync(0, 'utf8').trim();\n\n" },
  { id: "CSHARP_12", label: "C#", monaco: "csharp", file: "Program.cs", starter: "using System;\n\nclass Program {\n    static void Main() {\n        \n    }\n}\n" },
  { id: "C17", label: "C", monaco: "c", file: "main.c", starter: "#include <stdio.h>\n\nint main(void) {\n    \n    return 0;\n}\n" },
  { id: "GO120", label: "Go", monaco: "go", file: "main.go", starter: "package main\n\nfunc main() {\n    \n}\n" },
  { id: "PHP81", label: "PHP", monaco: "php", file: "main.php", starter: "<?php\n$input = trim(stream_get_contents(STDIN));\n\n" },
  { id: "RUST2021", label: "Rust", monaco: "rust", file: "main.rs", starter: "use std::io::{self, Read};\n\nfn main() {\n    let mut input = String::new();\n    io::stdin().read_to_string(&mut input).unwrap();\n}\n" }
];

export function courseLanguage(language: string | null | undefined) {
  return COURSE_LANGUAGES.find(item => item.id === language) ?? COURSE_LANGUAGES[0];
}

type LanguageExecutionProfile = {
  timeMultiplier: number;
  startupAllowanceMs: number;
  memoryMultiplier: number;
  minimumMemoryKb: number;
};

// UI mirror of the authoritative backend LanguageProfile policy.
const CODE_EXECUTION_PROFILES: Record<SubmissionLanguage, LanguageExecutionProfile> = {
  CPP23: { timeMultiplier: 1, startupAllowanceMs: 0, memoryMultiplier: 1, minimumMemoryKb: 0 },
  C17: { timeMultiplier: 1, startupAllowanceMs: 0, memoryMultiplier: 1, minimumMemoryKb: 0 },
  PYTHON312: { timeMultiplier: 3, startupAllowanceMs: 0, memoryMultiplier: 2, minimumMemoryKb: 128 * 1024 },
  PYPY312: { timeMultiplier: 3, startupAllowanceMs: 0, memoryMultiplier: 4, minimumMemoryKb: 256 * 1024 },
  JAVA21: { timeMultiplier: 2, startupAllowanceMs: 500, memoryMultiplier: 3, minimumMemoryKb: 256 * 1024 },
  RUST2021: { timeMultiplier: 1, startupAllowanceMs: 0, memoryMultiplier: 2, minimumMemoryKb: 128 * 1024 },
  GO120: { timeMultiplier: 1, startupAllowanceMs: 0, memoryMultiplier: 2, minimumMemoryKb: 128 * 1024 },
  JAVASCRIPT_ES2022: { timeMultiplier: 2, startupAllowanceMs: 100, memoryMultiplier: 3, minimumMemoryKb: 256 * 1024 },
  TYPESCRIPT5: { timeMultiplier: 2, startupAllowanceMs: 100, memoryMultiplier: 3, minimumMemoryKb: 256 * 1024 },
  CSHARP_12: { timeMultiplier: 2, startupAllowanceMs: 500, memoryMultiplier: 3, minimumMemoryKb: 256 * 1024 },
  PHP81: { timeMultiplier: 3, startupAllowanceMs: 0, memoryMultiplier: 2, minimumMemoryKb: 128 * 1024 }
};

export function isLanguageRunnable(language: string | null | undefined): boolean {
  return typeof language === "string" && Object.prototype.hasOwnProperty.call(CODE_EXECUTION_PROFILES, language);
}

export function codeExecutionLimits(language: string | null | undefined, timeMs: number | null, memoryKb: number | null) {
  if (!isLanguageRunnable(language)) {
    return null;
  }
  const profile = CODE_EXECUTION_PROFILES[language as SubmissionLanguage];
  return {
    timeMs: timeMs === null ? null : timeMs * profile.timeMultiplier + profile.startupAllowanceMs,
    memoryKb: memoryKb === null ? null : Math.max(memoryKb * profile.memoryMultiplier, profile.minimumMemoryKb)
  };
}
