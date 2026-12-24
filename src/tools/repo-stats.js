import { z } from "zod";

// EXAMPLE: wrap a real API as an MCP tool. Swap the URL and the fields for your own app.
export function registerRepoStats(server, fetchImpl = fetch) {
  server.registerTool(
    "repo_stats",
    {
      description: "Get live stats for a public GitHub repository: stars, forks, open issues and language.",
      inputSchema: {
        owner: z.string().regex(/^[\w-]{1,39}$/),
        repo: z.string().regex(/^(?!\.{1,2}$)[\w.-]{1,100}$/)
      },
      outputSchema: {
        name: z.string(), stars: z.number(), forks: z.number(),
        openIssues: z.number(), language: z.string().nullable()
      }
    },
    async ({ owner, repo }) => {
      const fail = (text) => ({ isError: true, content: [{ type: "text", text }] });
      try {
        const res = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}`, {
          headers: { Accept: "application/vnd.github+json", "User-Agent": "node-mcp-learning-lab" },
          signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) return fail(`GitHub API returned ${res.status}.`);
        const data = await res.json();
        const stats = {
          name: data.full_name, stars: data.stargazers_count, forks: data.forks_count,
          openIssues: data.open_issues_count, language: data.language
        };
        return { content: [{ type: "text", text: JSON.stringify(stats) }], structuredContent: stats };
      } catch {
        return fail("GitHub API could not be reached.");
      }
    }
  );
}
