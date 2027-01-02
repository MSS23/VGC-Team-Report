// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TournamentTeamsPreview, TournamentTeamsSection } from "@/components/tournaments/TournamentTeams";
import { TOURNAMENT_TEAMS } from "@/data/tournament-teams";

// Regression (review 1, P2): the oldest winner led the preview and a newer one was left out.
it("previews the three newest winners, the newest first", () => {
  const html = renderToStaticMarkup(<TournamentTeamsPreview>Teams</TournamentTeamsPreview>);
  const shown = TOURNAMENT_TEAMS.filter((team) => html.includes(team.teamUrl)).sort((a, b) => html.indexOf(a.teamUrl) - html.indexOf(b.teamUrl));
  const newestWinners = TOURNAMENT_TEAMS.filter((team) => team.placement === 1).map((team) => team.event.date).sort().reverse().slice(0, 3);
  expect(shown.map((team) => team.placement)).toEqual([1, 1, 1]);
  expect(shown.map((team) => team.event.date)).toEqual(newestWinners);
});

it("shows the three newest winners on Explore and keeps every other team behind one disclosure", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(<TournamentTeamsSection />);
  const cards = [...root.querySelectorAll("article")];
  const more = root.querySelector("details article")?.closest("details");
  expect(more?.querySelector(":scope > summary")).toBeTruthy();
  expect(more?.open).toBe(false);
  expect(cards).toHaveLength(TOURNAMENT_TEAMS.length);

  const winners = TOURNAMENT_TEAMS.filter((team) => team.placement === 1)
    .sort((a, b) => b.event.date.localeCompare(a.event.date)).slice(0, 3);
  const shown = cards.filter((card) => !card.closest("details"));
  expect(shown).toHaveLength(winners.length);
  winners.forEach((team, i) => expect(shown[i].querySelector(`a[href="${team.teamUrl}"]`)).toBeTruthy());

  for (const team of TOURNAMENT_TEAMS) {
    const card = root.querySelector(`a[href="${team.teamUrl}"]`)?.closest("article");
    expect(card?.closest("details")).toBe(winners.includes(team) ? null : more);
    expect(card?.textContent).toContain(team.player);
    expect(card?.textContent).toContain(team.event.name);
    expect(card?.querySelector(`a[href="${team.event.resultsUrl}"]`)).toBeTruthy();
    const sheet = card?.querySelector("details");
    expect(sheet?.querySelector("summary")).toBeTruthy();
    expect(sheet?.open).toBe(false);
    const sets = sheet?.querySelectorAll("dl > div") ?? [];
    expect(sets).toHaveLength(team.sets.length);
    team.sets.forEach((set, index) => {
      const entry = sets[index];
      expect(card?.textContent).toContain(set.species);
      expect(card?.textContent).toContain(set.item);
      expect(entry.querySelector("dt")?.textContent).toBe(set.species);
      expect(entry.textContent).toContain(set.ability);
      expect(entry.textContent).toContain(set.nature);
      expect([...entry.querySelectorAll("li")].map((li) => li.textContent)).toEqual(set.moves);
    });
  }
});
