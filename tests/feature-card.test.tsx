import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FeatureCard } from "@/app/_components/feature-card";
import { ActivityIcon, BoxIcon, FlaskIcon, HeartPulseIcon, RocketIcon, SparklesIcon } from "@/app/_components/icons";

describe("FeatureCard", () => {
  it("renders a list item with its icon, title and text", () => {
    render(
      <ul>
        <FeatureCard icon={<HeartPulseIcon />} title="Health">
          Probes
        </FeatureCard>
      </ul>,
    );
    expect(screen.getByRole("listitem")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Health" })).toBeInTheDocument();
    expect(screen.getByText("Probes")).toBeInTheDocument();
  });

  it("renders every icon as an svg", () => {
    const icons = [ActivityIcon, BoxIcon, FlaskIcon, HeartPulseIcon, RocketIcon, SparklesIcon];
    for (const Icon of icons) {
      const { container, unmount } = render(<Icon />);
      expect(container.querySelector("svg")).not.toBeNull();
      unmount();
    }
  });
});
