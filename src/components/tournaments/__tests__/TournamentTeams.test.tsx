import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TournamentTeamsPreview } from "@/components/tournaments/TournamentTeams";
import { TOURNAMENT_TEAMS } from "@/data/tournament-teams";

// Regression (review 1, P2): the oldest winner led the preview and a newer one was left out.
it("previews the three newest winners, the newest first", () => {
  const html = renderToStaticMarkup(<TournamentTeamsPreview>Teams</TournamentTeamsPreview>);
  const shown = TOURNAMENT_TEAMS.filter((team) => html.includes(team.teamUrl)).sort((a, b) => html.indexOf(a.teamUrl) - html.indexOf(b.teamUrl));
  const newestWinners = TOURNAMENT_TEAMS.filter((team) => team.placement === 1).map((team) => team.event.date).sort().reverse().slice(0, 3);
  expect(shown.map((team) => team.placement)).toEqual([1, 1, 1]);
  expect(shown.map((team) => team.event.date)).toEqual(newestWinners);
});
