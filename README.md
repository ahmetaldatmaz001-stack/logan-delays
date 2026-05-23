# Why Your Boston Flight Is Late

A CS617 *Visualizing Boston* data story on flight delays at Boston Logan International Airport (BOS).

**Live site:** _add your GitHub Pages URL here_

## What it is

A scrolling, single-page data story built from real federal flight records and local weather data. It walks through three questions: *when* flights are delayed, *which* airlines are most reliable, and *why* delays actually happen at Logan.

## Data

- **BTS Reporting Carrier On-Time Performance** — U.S. Bureau of Transportation Statistics. Departures from BOS in January, April, and July 2025 (35,949 flights). Includes scheduled times, departure delays, cancellation flags, and the five DOT delay-cause categories.
- **NOAA Local Climatological Data** — National Centers for Environmental Information, Boston Logan station (WBAN 14739), Jan–Aug 2025. Daily and hourly precipitation.

### Data wrangling (`process_data.py`, Python + pandas)
1. Filtered the nationwide BTS files to `Origin == BOS`.
2. Built an hour-of-day × day-of-week matrix of average departure delay.
3. Computed per-airline on-time rate (share departing within 15 min) and average delay length when late.
4. Split routes into short-haul (Northeast/East-coast) vs long-haul (transcontinental/west).
5. Averaged the five delay-cause categories per flight, by month.
6. Aggregated NOAA precipitation and "wet days" by month.
7. Wrote everything to a single `data.json` the page loads at runtime.

## File structure

```
logan-delays/
├── index.html      # story structure + narrative
├── style.css       # dark airport-board aesthetic
├── script.js       # loads data.json, renders Plotly charts, runs audio
├── data.json       # processed real data
├── process_data.py # the pipeline that produced data.json
├── sounds/         # 5 ambient/scroll-triggered audio clips (see below)
└── README.md
```

## Sound files

The site loads 5 audio clips from `sounds/`. They are not committed; download free CC0 clips from https://pixabay.com/sound-effects/ and save with these exact names:

| File | Search term | Length |
|------|-------------|--------|
| `jet-ambience.mp3` | airport ambience | 20–60s loop |
| `atc-chatter.mp3` | air traffic control | 3–6s |
| `seatbelt-ding.mp3` | airplane bell | 1–3s |
| `wind-storm.mp3` | winter wind | 4–8s |
| `plane-takeoff.mp3` | jet takeoff | 4–8s |

A toggle in the top-right turns sound on; clips then fire as you scroll past each section. Missing files simply don't play — the site still works.

## Tech

Vanilla HTML/CSS/JS, no build step. [Plotly.js](https://plotly.com/javascript/) (CDN) for charts. Hosted on GitHub Pages.

## Reproducing the data

```
pip install pandas
python3 process_data.py   # expects the BTS + NOAA CSVs alongside it
```

## Author

Ahmet Aldatmaz · CS617 Visualizing Boston · Spring 2026
