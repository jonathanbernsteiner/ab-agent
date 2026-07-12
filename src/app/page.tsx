import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-10 px-6 py-16 text-center">
      <div className="space-y-4">
        <span className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">
          MVP · v0.1
        </span>
        <h1 className="text-balance text-5xl font-semibold tracking-tight sm:text-6xl">
          AB Agent
        </h1>
        <p className="text-balance text-lg text-muted-foreground">
          The starting point for AB Agent. Next.js, TypeScript, Tailwind, and
          shadcn/ui — wired up and ready to build on.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button size="lg">Get started</Button>
        <Button size="lg" variant="outline" asChild>
          <a
            href="https://nextjs.org/docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            Docs
          </a>
        </Button>
      </div>

      <div className="grid w-full gap-4 sm:grid-cols-3">
        {[
          {
            title: "Typed",
            body: "End-to-end TypeScript with strict config.",
          },
          {
            title: "Styled",
            body: "Tailwind v4 + shadcn/ui components.",
          },
          {
            title: "Deployable",
            body: "One command to ship on Vercel.",
          },
        ].map((f) => (
          <Card key={f.title} className="text-left">
            <CardHeader>
              <CardTitle>{f.title}</CardTitle>
              <CardDescription>{f.body}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Replace this with your first real feature.
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
