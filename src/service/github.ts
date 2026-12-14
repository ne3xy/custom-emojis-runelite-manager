import { createHash } from "node:crypto";
import { Octokit } from "octokit";
import type { AddedEmoji } from "../command/add.ts";

const octokit = new Octokit({
    auth: process.env.GITHUB_TOKEN
});

export class DuplicateEmojiError extends Error {
    constructor(existingPath: string) {
        super(`An emoji with identical contents already exists as ${existingPath}.`);
        this.name = "DuplicateEmojiError";
    }
}

export async function pushToGitHub(emoji: AddedEmoji) {
    const filePath = `${emoji.name}.${emoji.ext}`;
    const blobSha = createHash("sha1")
        .update(`blob ${emoji.imageData.length}\0`)
        .update(emoji.imageData)
        .digest("hex");

    const owner = process.env.GITHUB_OWNER!;
    const repo = process.env.GITHUB_REPO!;
    const branch = process.env.GITHUB_BRANCH!;

    const branchInfo = await octokit.rest.repos.getBranch({
        owner,
        repo,
        branch,
    });
    const tree = await octokit.rest.git.getTree({
        owner,
        repo,
        tree_sha: branchInfo.data.commit.commit.tree.sha,
        recursive: "true",
    });

    const existing = tree.data.tree.find(entry =>
        entry.type === "blob"
        && entry.sha === blobSha
        && /\.(gif|png)$/i.test(entry.path ?? "")
    );

    if (existing) {
        throw new DuplicateEmojiError(existing.path ?? "an existing emoji");
    }

    const sha = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: filePath,
        branch,
    }).catch(() => null).then(content => (content?.data as any)?.sha);
    
    await octokit.rest.repos.createOrUpdateFileContents({
        owner,
        repo,
        path: filePath,
        message: `Add emoji: ${emoji.name}`,
        content: emoji.imageData.toString("base64"),
        sha: sha,
        branch
    });
}