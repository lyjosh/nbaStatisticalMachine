"""Entirely synthetic test observations. No real player statistics or coordinates."""


def fixture():
    players = [{"id": f"demo-{i}", "name": name, "position": pos, "debut_year": 2020,
                "height_cm": height, "draft_year": 2020} for i, (name, pos, height) in enumerate([
                ("Alex Morgan (demo)", "G", 191), ("Jordan Rivers (demo)", "C", 211),
                ("Casey Brooks (demo)", "F", 203), ("Taylor Reed (demo)", "G", 193),
                ("Sam Parker (demo)", "F", 201), ("Cameron Hayes (demo)", "C", 213)])]
    teams = [{"id": "demo-east", "name": "East City (demo)", "abbreviation": "EAS", "conference": "East"},
             {"id": "demo-west", "name": "West City (demo)", "abbreviation": "WST", "conference": "West"}]
    stats = []
    for year in (2022, 2023, 2024):
        season = f"{year}-{str(year+1)[-2:]}"
        for i in range(6):
            stats.append(dict(player_id=f"demo-{i}", season=season, team_id=teams[i % 2]["id"], age=24+i,
                games=60, minutes=1800+i*50, pts=1100+i*120+(year-2022)*80, reb=240+i*50,
                ast=400-i*40, stl=60, blk=20+i*10, tov=120, fgm=420+i*20, fga=950+i*50,
                fg3m=100+i*10, fg3a=300+i*20, ftm=160+i*10, fta=200+i*10,
                possessions=3500, provider="synthetic"))
    games = [dict(id="demo-game", season="2024-25", date="2025-04-10", home_team_id="demo-east",
                  away_team_id="demo-west", home_score=108, away_score=102, provider="synthetic")]
    # Exact synthetic test coordinates, deliberately fixed rather than estimated NBA shots.
    points = [(0, 5, True, 2), (20, 30, True, 2), (-30, 80, False, 2), (200, 170, True, 3),
              (-220, 30, False, 3), (0, 250, True, 3), (110, 160, False, 2), (-150, 210, False, 3)]
    return {"players": players, "teams": teams,
        "seasons": [{"id": f"{y}-{str(y+1)[-2:]}", "start_year": y} for y in (2022, 2023, 2024)],
        "player_season_stats": stats, "games": games,
        "team_season_stats": [dict(team_id=t["id"], season="2024-25", games=60, wins=36-i*4, losses=24+i*4,
             minutes=14400, pts=6500-i*100, reb=2700, ast=1500, fgm=2450, fga=5400, fg3m=800, fg3a=2200,
             ftm=800, fta=1000, possessions=5900, provider="synthetic") for i, t in enumerate(teams)],
        "shot_attempts": [dict(provider="synthetic", game_id="demo-game", event_id=str(i), player_id="demo-0",
             team_id="demo-east", season="2024-25", x=x, y=y, made=made, shot_value=value,
             zone="Above the Break 3" if value == 3 else "Mid-Range", period=1, seconds_remaining=500-i*20)
             for i, (x, y, made, value) in enumerate(points)]}
