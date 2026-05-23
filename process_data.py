#!/usr/bin/env python3
"""
Logan Delays — data processing pipeline
Reads BTS monthly CSVs + NOAA LCD CSV, filters to BOS, aggregates,
and writes a single data.json the website loads.
"""
import pandas as pd
import numpy as np
import json
import glob
import os

BTS_COLS = ['Year','Month','DayOfWeek','FlightDate','Reporting_Airline','Origin','Dest',
            'CRSDepTime','DepDelay','DepDel15','Cancelled',
            'CarrierDelay','WeatherDelay','NASDelay','SecurityDelay','LateAircraftDelay']

AIRLINE_NAMES = {
    'AA':'American','AS':'Alaska','B6':'JetBlue','DL':'Delta','F9':'Frontier',
    'G4':'Allegiant','HA':'Hawaiian','NK':'Spirit','UA':'United','WN':'Southwest',
    # regionals -> shown under their own label for honesty
    'MQ':'Envoy','YX':'Republic','OO':'SkyWest','OH':'PSA','9E':'Endeavor','MX':'Breeze'
}

# Major carriers we'll feature in the airline ranking (enough volume to be meaningful)
FEATURED = ['B6','DL','AA','UA','WN','NK','AS','F9']

DOW_NAMES = {1:'Mon',2:'Tue',3:'Wed',4:'Thu',5:'Fri',6:'Sat',7:'Sun'}


def load_bts(upload_dir):
    """Load every BTS monthly CSV in the upload dir, filter to BOS departures."""
    files = (glob.glob(os.path.join(upload_dir, "On_Time_Reporting_Carrier*.csv"))
             + glob.glob(os.path.join(upload_dir, "bos_*.csv")))
    frames = []
    for f in files:
        d = pd.read_csv(f, usecols=BTS_COLS, low_memory=False)
        d = d[d['Origin'] == 'BOS'].copy()
        frames.append(d)
        print(f"  {os.path.basename(f)}: {len(d)} BOS flights")
    bos = pd.concat(frames, ignore_index=True)
    print(f"Total BOS departures across all months: {len(bos)}")
    return bos


def hour_of(crs):
    """CRSDepTime is an int like 1430 -> hour 14."""
    try:
        return int(crs) // 100
    except (ValueError, TypeError):
        return np.nan


def build_heatmap(bos):
    """Avg departure delay by day-of-week x hour-of-day."""
    d = bos.copy()
    d['hour'] = d['CRSDepTime'].apply(hour_of)
    d = d[(d['hour'] >= 5) & (d['hour'] <= 23)]
    d = d[d['DepDelay'].notna()]
    # pivot: rows = dow 1..7, cols = hour 5..23
    pivot = d.pivot_table(index='DayOfWeek', columns='hour',
                          values='DepDelay', aggfunc='mean')
    hours = list(range(5, 24))
    days = [1,2,3,4,5,6,7]
    z = []
    for dow in days:
        row = []
        for h in hours:
            v = pivot.loc[dow, h] if (dow in pivot.index and h in pivot.columns) else None
            row.append(round(float(v), 1) if pd.notna(v) else None)
        z.append(row)
    return {
        'z': z,
        'days': [DOW_NAMES[d] for d in days],
        'hours': [f"{h%12 or 12}{'am' if h<12 else 'pm'}" for h in hours]
    }


def build_airlines(bos, dest_filter=None, featured=FEATURED):
    """On-time % and avg delay-when-late per featured airline.
       dest_filter: optional set of destination airports (for transatlantic)."""
    d = bos.copy()
    if dest_filter is not None:
        d = d[d['Dest'].isin(dest_filter)]
    d = d[d['DepDelay'].notna()]
    rows = []
    for code in featured:
        sub = d[d['Reporting_Airline'] == code]
        if len(sub) < 30:  # not enough data to be meaningful
            continue
        on_time = (sub['DepDel15'] == 0).mean() * 100
        delayed = sub[sub['DepDelay'] > 15]
        avg_delay = delayed['DepDelay'].mean() if len(delayed) else 0
        rows.append({
            'code': code,
            'name': AIRLINE_NAMES.get(code, code),
            'onTime': round(on_time, 1),
            'avgDelay': round(float(avg_delay), 1),
            'flights': len(sub)
        })
    rows.sort(key=lambda r: r['onTime'], reverse=True)
    return rows


def build_causes(bos):
    """Avg delay minutes per flight by cause, by month."""
    d = bos.copy()
    cause_cols = ['CarrierDelay','WeatherDelay','NASDelay','SecurityDelay','LateAircraftDelay']
    for c in cause_cols:
        d[c] = pd.to_numeric(d[c], errors='coerce').fillna(0)
    g = d.groupby('Month')[cause_cols].mean().round(2)
    months = sorted(d['Month'].unique())
    return {
        'months': [int(m) for m in months],
        'carrier': [float(g.loc[m,'CarrierDelay']) for m in months],
        'weather': [float(g.loc[m,'WeatherDelay']) for m in months],
        'nas': [float(g.loc[m,'NASDelay']) for m in months],
        'lateAircraft': [float(g.loc[m,'LateAircraftDelay']) for m in months],
        'security': [float(g.loc[m,'SecurityDelay']) for m in months],
    }


def build_weather(noaa_path):
    """Monthly precipitation from NOAA LCD. Snowfall is mostly blank in LCD daily
       rows, so we use precipitation (rain + liquid-equivalent of snow), which is
       well-populated, plus count of precipitation days as a second signal."""
    w = pd.read_csv(noaa_path, low_memory=False)
    w['DATE'] = pd.to_datetime(w['DATE'], errors='coerce')
    w['month'] = w['DATE'].dt.month

    # Daily precipitation: 'T' = trace -> tiny value; blanks -> NaN
    w['precip'] = pd.to_numeric(
        w['DailyPrecipitation'].replace('T', 0.005).replace('', np.nan),
        errors='coerce')

    # Hourly precipitation as a backup signal for wet days
    w['hprecip'] = pd.to_numeric(
        w['HourlyPrecipitation'].replace('T', 0.005).replace('', np.nan),
        errors='coerce')

    months = sorted([int(m) for m in w['month'].dropna().unique()])
    monthly_precip = []
    wet_days = []
    for m in months:
        sub = w[w['month'] == m]
        # total monthly precip from daily rows
        tot = sub['precip'].sum(skipna=True)
        if tot == 0:  # fall back to hourly sum if daily blank
            tot = sub['hprecip'].sum(skipna=True)
        monthly_precip.append(round(float(tot), 2))
        # number of distinct days with measurable precip
        sub_days = sub.dropna(subset=['precip'])
        wet = (sub_days['precip'] > 0.01).sum()
        wet_days.append(int(wet))

    return {
        'months': months,
        'precip': monthly_precip,
        'wetDays': wet_days,
    }


def headline_stats(bos):
    """A few summary numbers for the intro/conclusion copy."""
    d = bos[bos['DepDelay'].notna()]
    return {
        'totalFlights': int(len(bos)),
        'avgDelay': round(float(d['DepDelay'].mean()), 1),
        'pctDelayed': round(float((d['DepDel15']==1).mean()*100), 1),
        'pctCancelled': round(float(bos['Cancelled'].mean()*100), 1),
        'airlineCount': int(bos['Reporting_Airline'].nunique()),
    }


def main():
    upload = "/mnt/user-data/uploads"
    noaa = os.path.join(upload, "4320637.csv")

    print("Loading BTS files...")
    bos = load_bts(upload)

    # Short-haul (Northeast/East-coast hops) vs long-haul (transcon/west)
    shorthaul = {'DCA','LGA','JFK','EWR','PHL','BWI','PIT','DTW','ORD','CLT',
                 'RDU','BUF','ALB','PVD','BDL','MDT','ROC','SYR','PWM','BGR'}
    longhaul = {'SFO','LAX','SEA','DEN','PHX','LAS','SAN','PDX','SLC','OAK','SJC','SMF'}

    data = {
        'heatmap': build_heatmap(bos),
        'airlinesDomestic': build_airlines(bos),
        'haul': {
            'shortHaul': build_airlines(bos[bos['Dest'].isin(shorthaul)]),
            'longHaul': build_airlines(bos[bos['Dest'].isin(longhaul)]),
            'shortHaulOverall': round(float((bos[bos['Dest'].isin(shorthaul)]['DepDel15']==0).mean()*100), 1),
            'longHaulOverall': round(float((bos[bos['Dest'].isin(longhaul)]['DepDel15']==0).mean()*100), 1),
        },
        'causes': build_causes(bos),
        'weather': build_weather(noaa),
        'stats': headline_stats(bos),
    }

    out = "/home/claude/logan-delays/data.json"
    with open(out, 'w') as f:
        json.dump(data, f, indent=2)
    print(f"\nWrote {out}")
    print("\nHeadline stats:", json.dumps(data['stats'], indent=2))
    print("\nDomestic airline ranking:")
    for a in data['airlinesDomestic']:
        print(f"  {a['name']}: {a['onTime']}% on-time, {a['avgDelay']}min avg delay ({a['flights']} flights)")
    print("\nShort-haul overall on-time:", data['haul']['shortHaulOverall'], "%")
    print("Long-haul overall on-time:", data['haul']['longHaulOverall'], "%")
    print("\nWeather (monthly precip):")
    for i, m in enumerate(data['weather']['months']):
        print(f"  Month {m}: {data['weather']['precip'][i]} in, {data['weather']['wetDays'][i]} wet days")


if __name__ == '__main__':
    main()
