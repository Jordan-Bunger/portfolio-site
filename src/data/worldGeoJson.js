/**
 * Lightweight Embedded Stylized World GeoJSON (RFC 7946 FeatureCollection)
 *
 * Pure-JS, zero external tiles or network fetches.
 * Coordinates follow strict RFC 7946 [longitude, latitude] ordering.
 * Layers:
 *   - 'country' : Major world landmasses, coastlines, and key international borders
 *   - 'state'   : Contiguous US state boundaries & neighboring Canadian province borders
 */

import { latLonTo3D } from '../math/structures/geographiesPlugin.js';

function polygonFeature(id, name, layer, rings) {
  return {
    type: 'Feature',
    properties: { id, name, layer },
    geometry: { type: 'Polygon', coordinates: rings },
  };
}

function lineFeature(id, name, layer, coords) {
  return {
    type: 'Feature',
    properties: { id, name, layer },
    geometry: { type: 'LineString', coordinates: coords },
  };
}

function multiLineFeature(id, name, layer, lines) {
  return {
    type: 'Feature',
    properties: { id, name, layer },
    geometry: { type: 'MultiLineString', coordinates: lines },
  };
}

export const WORLD_GEOJSON = Object.freeze({
  type: 'FeatureCollection',
  features: [
    // =========================================================================
    // LAYER: 'country' — Stylized World Coastlines & Key National Borders
    // =========================================================================

    // North America: Contiguous United States
    polygonFeature('usa-contiguous', 'United States', 'country', [[
      [-124.7, 48.4], [-122.8, 49.0], [-117.0, 49.0], [-110.0, 49.0], [-104.0, 49.0],
      [-95.2, 49.0], [-94.6, 48.7], [-90.0, 48.0], [-88.0, 47.4], [-84.8, 46.5],
      [-82.4, 45.8], [-82.5, 43.0], [-83.1, 42.3], [-80.5, 42.3], [-79.0, 43.2],
      [-76.2, 44.1], [-74.8, 45.0], [-71.5, 45.0], [-69.2, 47.4], [-67.8, 47.0],
      [-67.0, 44.8], [-70.0, 43.6], [-70.6, 41.7], [-72.0, 41.3], [-74.0, 40.5],
      [-74.8, 38.9], [-75.5, 37.9], [-75.9, 36.5], [-75.5, 35.2], [-78.0, 33.9],
      [-80.8, 32.1], [-81.4, 30.7], [-80.1, 25.8], [-81.8, 25.1], [-82.8, 27.9],
      [-84.0, 30.0], [-87.5, 30.3], [-89.4, 29.1], [-93.8, 29.7], [-97.2, 27.8],
      [-97.2, 26.0], [-99.1, 26.4], [-101.4, 29.8], [-104.4, 29.6], [-106.5, 31.8],
      [-109.0, 31.3], [-111.1, 31.3], [-114.7, 32.7], [-117.1, 32.5], [-118.5, 34.0],
      [-120.6, 34.6], [-122.5, 37.8], [-124.4, 40.4], [-124.5, 42.8], [-124.0, 46.2],
      [-124.7, 48.4],
    ]]),

    // Alaska
    polygonFeature('usa-alaska', 'Alaska', 'country', [[
      [-141.0, 69.6], [-156.5, 71.3], [-166.0, 68.5], [-165.8, 64.5], [-161.8, 59.5],
      [-164.0, 54.8], [-154.0, 57.5], [-147.0, 60.5], [-139.0, 59.5], [-131.5, 55.2],
      [-130.0, 56.0], [-141.0, 60.3], [-141.0, 69.6],
    ]]),

    // Canada Mainland
    polygonFeature('canada', 'Canada', 'country', [[
      [-141.0, 69.6], [-128.0, 70.0], [-114.0, 68.8], [-95.0, 69.5], [-82.0, 66.5],
      [-78.0, 62.5], [-64.5, 60.5], [-55.6, 52.0], [-61.0, 49.8], [-64.5, 48.5],
      [-60.0, 45.8], [-65.5, 43.6], [-67.0, 44.8], [-67.8, 47.0], [-69.2, 47.4],
      [-71.5, 45.0], [-74.8, 45.0], [-76.2, 44.1], [-79.0, 43.2], [-80.5, 42.3],
      [-83.1, 42.3], [-82.5, 43.0], [-82.4, 45.8], [-84.8, 46.5], [-88.0, 47.4],
      [-90.0, 48.0], [-95.2, 49.0], [-110.0, 49.0], [-122.8, 49.0], [-124.0, 50.5],
      [-128.0, 52.2], [-130.5, 54.6], [-131.5, 55.2], [-141.0, 60.3], [-141.0, 69.6],
    ]]),

    // Baffin Island & Arctic Archipelago accent
    polygonFeature('canada-baffin', 'Baffin Island', 'country', [[
      [-85.0, 73.0], [-70.0, 71.0], [-62.0, 66.5], [-66.5, 62.5], [-77.0, 64.5],
      [-81.0, 69.5], [-85.0, 73.0],
    ]]),

    // Greenland
    polygonFeature('greenland', 'Greenland', 'country', [[
      [-44.0, 60.0], [-53.5, 65.5], [-56.0, 73.5], [-68.0, 78.5], [-52.0, 82.5],
      [-28.0, 83.0], [-17.0, 79.0], [-21.5, 70.5], [-36.5, 65.5], [-44.0, 60.0],
    ]]),

    // Mexico & Central America
    polygonFeature('mexico-ca', 'Mexico & Central America', 'country', [[
      [-117.1, 32.5], [-114.7, 32.7], [-111.1, 31.3], [-106.5, 31.8], [-104.4, 29.6],
      [-101.4, 29.8], [-97.2, 26.0], [-97.8, 22.2], [-96.0, 19.0], [-92.5, 18.5],
      [-90.4, 21.1], [-87.0, 21.4], [-88.3, 15.8], [-83.4, 15.0], [-83.5, 10.5],
      [-79.5, 9.0], [-77.4, 8.2], [-78.2, 7.5], [-82.5, 8.5], [-85.7, 10.5],
      [-92.2, 14.5], [-99.8, 16.8], [-105.5, 20.5], [-109.5, 25.0], [-114.5, 31.3],
      [-110.2, 23.0], [-112.0, 25.5], [-115.0, 29.0], [-117.1, 32.5],
    ]]),

    // Cuba
    polygonFeature('cuba', 'Cuba', 'country', [[
      [-84.9, 21.9], [-81.0, 23.1], [-75.5, 20.9], [-74.2, 20.1], [-77.5, 19.9],
      [-81.8, 22.1], [-84.9, 21.9],
    ]]),

    // South America
    polygonFeature('south-america', 'South America', 'country', [[
      [-77.4, 8.2], [-75.5, 10.8], [-71.5, 12.2], [-62.0, 10.5], [-52.0, 4.5],
      [-48.0, 0.0], [-35.2, -5.8], [-34.8, -8.5], [-38.5, -13.0], [-40.5, -21.5],
      [-48.5, -26.5], [-53.5, -33.8], [-57.5, -38.0], [-65.0, -43.0], [-67.5, -52.5],
      [-68.0, -55.0], [-73.5, -53.5], [-75.5, -46.5], [-73.0, -37.0], [-71.5, -30.0],
      [-70.5, -18.5], [-77.5, -12.0], [-81.3, -4.7], [-79.8, 1.5], [-77.4, 8.2],
    ]]),

    // South America Internal Borders (Brazil / Argentina / Andes)
    multiLineFeature('sa-borders', 'South America Borders', 'country', [
      [[-60.5, 5.2], [-67.0, 1.8], [-70.0, -4.2], [-73.5, -7.5], [-69.5, -11.0], [-65.0, -10.5], [-58.0, -19.8], [-54.5, -25.5], [-53.5, -33.8]],
      [[-70.0, -18.0], [-68.0, -23.0], [-70.5, -33.0], [-71.5, -42.0], [-72.5, -51.5]],
    ]),

    // Europe — United Kingdom & Ireland
    polygonFeature('uk', 'United Kingdom', 'country', [[
      [-5.6, 50.1], [-1.5, 50.8], [1.7, 51.4], [1.7, 52.8], [-0.2, 53.6],
      [-1.5, 55.6], [-3.0, 58.6], [-5.2, 58.4], [-5.8, 55.8], [-4.8, 54.6],
      [-3.2, 53.4], [-5.2, 51.8], [-5.6, 50.1],
    ]]),
    polygonFeature('ireland', 'Ireland', 'country', [[
      [-9.8, 51.6], [-6.2, 52.2], [-6.0, 54.4], [-8.4, 55.2], [-10.2, 53.6], [-9.8, 51.6],
    ]]),
    polygonFeature('iceland', 'Iceland', 'country', [[
      [-23.5, 64.0], [-14.0, 64.5], [-15.0, 66.2], [-22.5, 66.0], [-23.5, 64.0],
    ]]),

    // Europe — Germany (crisp outline highlighting Berlin stop)
    polygonFeature('germany', 'Germany', 'country', [[
      [6.0, 50.8], [7.1, 53.5], [8.6, 54.9], [10.0, 54.8], [14.2, 53.9],
      [14.7, 51.2], [12.1, 50.3], [13.8, 48.6], [12.9, 47.5], [10.2, 47.3],
      [7.6, 47.6], [8.2, 49.0], [6.4, 49.5], [6.0, 50.8],
    ]]),

    // Europe — Western & Southern Mainland (Iberia, France, Italy, Balkans)
    polygonFeature('europe-west-south', 'Western & Southern Europe', 'country', [[
      [-9.3, 38.7], [-9.0, 43.0], [-1.8, 43.4], [-4.5, 48.4], [2.2, 51.0],
      [6.0, 53.4], [8.6, 54.9], [10.2, 57.7], [11.0, 55.4], [14.2, 53.9],
      [19.0, 54.5], [24.0, 57.0], [28.0, 60.0], [30.0, 59.8], [30.5, 46.5],
      [28.5, 42.0], [26.0, 40.8], [23.8, 38.0], [22.5, 36.5], [20.0, 39.5],
      [19.2, 42.0], [13.8, 45.6], [12.5, 44.0], [16.0, 41.8], [18.4, 40.1],
      [15.6, 38.0], [12.3, 41.8], [8.9, 44.4], [5.2, 43.3], [3.2, 42.4],
      [-0.5, 38.2], [-5.4, 36.1], [-9.0, 37.0], [-9.3, 38.7],
    ]]),

    // Europe Internal Borders (France/Spain, France/Italy, Poland/Central, Alps)
    multiLineFeature('europe-borders', 'Europe Borders', 'country', [
      [[-1.8, 43.4], [3.2, 42.4]],
      [[7.6, 47.6], [6.8, 45.8], [7.5, 43.8]],
      [[14.7, 51.2], [18.8, 49.5], [22.5, 49.0], [23.8, 52.0], [22.8, 54.4]],
      [[10.2, 47.3], [13.8, 46.5], [16.8, 48.0], [13.8, 48.6]],
    ]),

    // Scandinavia
    polygonFeature('scandinavia', 'Scandinavia', 'country', [[
      [5.2, 59.0], [5.0, 62.0], [10.5, 64.5], [16.0, 68.5], [25.5, 71.0],
      [31.0, 69.8], [29.0, 66.0], [29.5, 60.5], [22.5, 60.2], [21.5, 63.5],
      [25.0, 65.6], [21.5, 64.5], [18.2, 59.3], [14.2, 55.4], [11.5, 58.2],
      [8.0, 58.0], [5.2, 59.0],
    ]]),

    // Africa
    polygonFeature('africa', 'Africa', 'country', [[
      [-6.0, 35.8], [3.0, 36.8], [11.0, 37.0], [11.5, 33.0], [20.0, 32.0],
      [32.5, 31.2], [35.0, 26.0], [43.2, 12.6], [51.3, 11.8], [45.0, 2.0],
      [40.5, -5.0], [40.5, -14.5], [35.0, -24.0], [28.0, -33.0], [20.0, -34.8],
      [18.3, -34.0], [14.5, -22.5], [11.8, -16.0], [12.0, -6.0], [9.3, 3.8],
      [3.0, 6.4], [-7.5, 4.5], [-13.5, 9.5], [-17.4, 14.7], [-16.0, 21.0],
      [-10.0, 30.0], [-6.0, 35.8],
    ]]),
    polygonFeature('madagascar', 'Madagascar', 'country', [[
      [49.3, -12.2], [50.2, -16.5], [47.0, -25.0], [44.0, -24.5], [44.5, -18.0], [49.3, -12.2],
    ]]),

    // Eurasia / Asia Mainland
    polygonFeature('asia-mainland', 'Asia & Eurasia', 'country', [[
      [30.0, 59.8], [33.0, 69.0], [44.0, 67.5], [60.0, 69.5], [75.0, 72.5],
      [104.0, 77.5], [135.0, 72.0], [168.0, 69.5], [178.0, 66.0], [162.0, 60.0],
      [156.5, 51.0], [141.0, 54.0], [135.0, 44.0], [129.0, 35.1], [126.2, 34.8],
      [126.5, 37.8], [124.2, 39.8], [118.0, 39.0], [122.0, 37.2], [121.8, 31.0],
      [119.5, 25.5], [114.2, 22.3], [108.5, 21.5], [109.2, 13.0], [105.0, 8.8],
      [100.5, 13.5], [103.8, 1.3], [99.8, 6.5], [96.5, 16.5], [92.2, 21.0],
      [88.5, 22.0], [80.3, 13.0], [77.5, 8.1], [72.8, 19.0], [68.8, 22.5],
      [66.8, 25.0], [56.5, 26.2], [59.8, 22.5], [53.0, 16.5], [43.5, 12.6],
      [35.0, 29.5], [35.5, 36.0], [27.0, 36.8], [26.2, 40.0], [36.0, 41.5],
      [41.5, 42.0], [37.0, 45.2], [30.5, 46.5], [30.0, 59.8],
    ]]),

    // Asia Internal Key Borders (Russia/China, India/China)
    multiLineFeature('asia-borders', 'Asia Borders', 'country', [
      [[48.0, 51.0], [62.0, 53.5], [75.0, 54.0], [87.0, 49.0], [96.0, 50.0], [116.0, 49.8], [134.0, 48.0]],
      [[74.0, 36.5], [79.0, 32.5], [88.0, 27.8], [96.5, 28.0], [97.5, 22.0]],
    ]),

    // Japan
    polygonFeature('japan-honshu', 'Japan', 'country', [[
      [130.9, 33.9], [135.5, 33.5], [139.8, 35.6], [141.0, 38.5], [141.4, 41.4],
      [140.0, 40.8], [139.0, 37.9], [136.5, 36.8], [132.5, 35.3], [130.9, 33.9],
    ]]),
    polygonFeature('japan-hokkaido', 'Hokkaido', 'country', [[
      [140.2, 41.6], [143.2, 42.0], [145.6, 43.4], [144.2, 44.3], [141.7, 45.4],
      [141.2, 43.2], [140.2, 41.6],
    ]]),

    // Indonesia & Philippines accents
    polygonFeature('indonesia-sumatra', 'Sumatra', 'country', [[
      [95.3, 5.5], [100.5, 2.0], [105.8, -5.8], [103.5, -5.0], [98.0, 1.5], [95.3, 5.5],
    ]]),
    polygonFeature('indonesia-borneo', 'Borneo', 'country', [[
      [109.0, 1.5], [116.5, 6.8], [118.8, 1.0], [116.0, -3.8], [110.2, -3.2], [109.0, 1.5],
    ]]),
    polygonFeature('philippines', 'Philippines', 'country', [[
      [120.5, 18.4], [122.5, 17.5], [124.2, 13.0], [126.2, 7.0], [124.0, 6.2],
      [122.0, 10.5], [120.0, 14.5], [120.5, 18.4],
    ]]),

    // Oceania — Australia & New Zealand
    polygonFeature('australia', 'Australia', 'country', [[
      [114.2, -21.8], [122.2, -18.0], [130.8, -12.4], [136.8, -12.2], [136.5, -15.5],
      [141.5, -16.8], [142.5, -10.8], [145.5, -15.5], [150.5, -22.5], [153.6, -28.2],
      [151.2, -33.9], [149.9, -37.5], [144.8, -38.4], [138.5, -35.0], [131.0, -31.6],
      [122.0, -33.9], [115.1, -34.2], [113.5, -26.5], [114.2, -21.8],
    ]]),
    polygonFeature('nz-north', 'New Zealand North', 'country', [[
      [172.7, -34.5], [178.4, -37.7], [175.3, -41.5], [173.8, -39.2], [174.5, -36.8], [172.7, -34.5],
    ]]),
    polygonFeature('nz-south', 'New Zealand South', 'country', [[
      [172.8, -40.7], [174.2, -41.7], [170.5, -45.9], [166.5, -46.2], [168.5, -43.8], [172.8, -40.7],
    ]]),

    // Subtle Antarctica Rim
    lineFeature('antarctica-rim', 'Antarctica Rim', 'country', [
      [-180, -72], [-150, -75], [-120, -73], [-90, -71], [-62, -64],
      [-55, -72], [-30, -75], [0, -70], [30, -70], [60, -68],
      [90, -67], [120, -67], [150, -68], [180, -72],
    ]),

    // =========================================================================
    // LAYER: 'state' — Contiguous US State & Canadian Province Borders
    // =========================================================================

    // Pacific NW & West Coast (WA, OR, CA, ID, NV, AZ)
    multiLineFeature('us-west-states', 'US West States', 'state', [
      // WA / OR (Columbia River & 46th parallel)
      [[-124.0, 46.2], [-122.7, 45.6], [-119.0, 46.0], [-117.0, 46.0]],
      // WA / ID
      [[-117.0, 49.0], [-117.0, 46.0], [-116.9, 44.8]],
      // OR / ID (Snake River)
      [[-116.9, 44.8], [-117.0, 42.0]],
      // OR / CA & NV (42nd parallel)
      [[-124.2, 42.0], [-120.0, 42.0], [-114.0, 42.0]],
      // CA / NV & AZ
      [[-120.0, 42.0], [-120.0, 39.0], [-114.6, 35.0], [-114.7, 32.7]],
      // NV / UT & AZ
      [[-114.0, 42.0], [-114.0, 37.0], [-114.6, 35.0]],
    ]),

    // Mountain West (MT, WY, CO, NM, UT, ID) — highlights Bozeman, MT corridor
    multiLineFeature('us-mountain-states', 'US Mountain States', 'state', [
      // ID / MT (Bitterroot & Continental Divide)
      [[-116.05, 49.0], [-115.6, 47.3], [-114.0, 45.6], [-113.0, 44.5], [-111.05, 44.5]],
      // ID / WY
      [[-111.05, 44.5], [-111.05, 42.0]],
      // MT / WY (45th parallel)
      [[-111.05, 45.0], [-104.05, 45.0]],
      // MT / ND & SD (104th meridian)
      [[-104.05, 49.0], [-104.05, 45.0]],
      // WY / SD & NE
      [[-104.05, 45.0], [-104.05, 41.0]],
      // WY / UT & CO (41st parallel)
      [[-111.05, 42.0], [-111.05, 41.0], [-109.05, 41.0], [-104.05, 41.0]],
      // UT / CO (109th meridian) & Four Corners
      [[-109.05, 41.0], [-109.05, 37.0]],
      // AZ / NM
      [[-109.05, 37.0], [-109.05, 31.3]],
      // UT-CO / AZ-NM (37th parallel)
      [[-114.0, 37.0], [-109.05, 37.0], [-103.0, 37.0]],
      // CO / NE & KS
      [[-104.05, 41.0], [-102.05, 41.0], [-102.05, 37.0]],
      // NM / TX & OK
      [[-103.0, 37.0], [-103.0, 32.0], [-106.5, 32.0]],
    ]),

    // Great Plains & Texas (ND, SD, NE, KS, OK, TX)
    multiLineFeature('us-plains-states', 'US Plains States', 'state', [
      // ND / SD
      [[-104.05, 45.9], [-96.55, 45.9]],
      // SD / NE
      [[-104.05, 43.0], [-96.45, 42.5]],
      // NE / KS
      [[-102.05, 40.0], [-95.3, 40.0]],
      // KS / OK
      [[-102.05, 37.0], [-94.6, 37.0]],
      // OK / TX (Panhandle + Red River)
      [[-103.0, 36.5], [-100.0, 36.5], [-100.0, 34.6], [-96.5, 33.8], [-94.4, 33.6]],
      // Plains Eastern Border (Red / Missouri Rivers: MN/ND-SD, IA/NE, MO/KS, AR/OK, LA/TX)
      [[-97.2, 49.0], [-96.55, 45.9], [-96.45, 42.5], [-95.8, 41.2], [-94.6, 39.1], [-94.6, 37.0], [-94.4, 33.6], [-94.0, 31.0], [-93.8, 29.7]],
    ]),

    // Midwest & Great Lakes (MN, IA, MO, WI, IL, MI, IN, OH)
    multiLineFeature('us-midwest-states', 'US Midwest States', 'state', [
      // MN / IA
      [[-96.45, 43.5], [-91.2, 43.5]],
      // IA / MO
      [[-95.7, 40.6], [-91.5, 40.6]],
      // MO / AR
      [[-94.6, 36.5], [-90.1, 36.5]],
      // AR / LA
      [[-94.0, 33.0], [-91.1, 33.0]],
      // Mississippi River spine (MN-WI, IA-IL, MO-IL/KY, AR-TN/MS, LA-MS)
      [[-92.2, 46.7], [-91.2, 43.5], [-90.2, 41.8], [-91.5, 40.6], [-90.1, 38.6], [-89.1, 37.0], [-90.1, 35.1], [-91.1, 33.0], [-91.6, 31.0], [-89.4, 29.1]],
      // WI / IL
      [[-90.6, 42.5], [-87.8, 42.5]],
      // IL / IN
      [[-87.5, 41.7], [-87.5, 39.3], [-88.0, 37.8]],
      // IN / OH
      [[-84.8, 41.7], [-84.8, 39.1]],
      // MI / IN & OH
      [[-86.8, 41.75], [-84.8, 41.7], [-83.4, 41.7]],
    ]),

    // Northeast & Mid-Atlantic (PA, NY, OH, WV, VA, MD, NJ, New England) — highlights Pittsburgh, PA
    multiLineFeature('us-northeast-states', 'US Northeast & Mid-Atlantic States', 'state', [
      // OH / PA & WV (Ohio River + 80.52°W border right beside Pittsburgh)
      [[-80.52, 42.0], [-80.52, 39.72], [-81.5, 39.3], [-82.6, 38.4]],
      // PA / NY (42nd parallel)
      [[-80.52, 42.0], [-75.35, 42.0], [-74.7, 41.35]],
      // PA / MD (Mason-Dixon line) & WV
      [[-80.52, 39.72], [-75.78, 39.72]],
      // PA / NJ (Delaware River)
      [[-74.7, 41.35], [-75.15, 40.7], [-74.75, 40.2], [-75.55, 39.72]],
      // NY / VT, MA, CT
      [[-73.35, 45.0], [-73.25, 42.7], [-73.5, 42.0], [-73.7, 41.0]],
      // VT / NH & ME
      [[-71.5, 45.0], [-72.5, 42.7]],
      [[-71.0, 45.2], [-70.7, 43.1]],
      // MA / VT-NH & CT-RI
      [[-73.25, 42.7], [-70.8, 42.85]],
      [[-73.5, 42.0], [-71.1, 42.0]],
    ]),

    // Southeast (KY, TN, WV, VA, NC, SC, GA, AL, MS, FL)
    multiLineFeature('us-southeast-states', 'US Southeast States', 'state', [
      // Ohio River (KY / IL-IN-OH)
      [[-89.1, 37.0], [-88.0, 37.8], [-85.7, 38.2], [-84.8, 39.1], [-82.6, 38.4]],
      // KY / TN & VA
      [[-89.1, 36.5], [-83.7, 36.6], [-82.0, 37.2], [-82.6, 38.4]],
      // TN / NC & VA
      [[-83.7, 36.6], [-81.7, 36.6], [-84.3, 35.0]],
      // VA / MD & WV & NC
      [[-79.5, 39.7], [-77.0, 38.9], [-76.3, 38.0]],
      [[-81.7, 36.6], [-75.9, 36.5]],
      // TN / MS, AL, GA (35th parallel)
      [[-90.1, 35.0], [-88.2, 35.0], [-85.6, 35.0], [-84.3, 35.0]],
      // MS / AL & AL / GA
      [[-88.2, 35.0], [-88.4, 30.4]],
      [[-85.6, 35.0], [-85.0, 32.5], [-85.0, 31.0]],
      // GA / SC & NC / SC
      [[-83.1, 35.0], [-80.8, 32.1]],
      [[-83.1, 35.0], [-80.8, 35.2], [-78.5, 33.9]],
      // FL / GA & AL
      [[-87.5, 31.0], [-85.0, 31.0], [-82.0, 30.6], [-81.4, 30.7]],
    ]),

    // Neighboring Canadian Province Borders (BC, AB, SK, MB, ON, QC)
    multiLineFeature('canada-provinces', 'Canadian Province Borders', 'state', [
      // BC / AB (Continental Divide + 120°W)
      [[-114.07, 49.0], [-116.5, 51.5], [-120.0, 54.0], [-120.0, 60.0]],
      // AB / SK (110°W)
      [[-110.0, 49.0], [-110.0, 60.0]],
      // SK / MB (~102°W)
      [[-101.4, 49.0], [-102.0, 60.0]],
      // MB / ON
      [[-95.15, 49.0], [-95.15, 52.8], [-89.0, 56.8]],
      // ON / QC (Ottawa River + 79.5°W)
      [[-74.8, 45.0], [-77.0, 46.0], [-79.5, 47.5], [-79.5, 51.5]],
      // 60th Parallel Territories border
      [[-139.0, 60.0], [-95.0, 60.0]],
    ]),
  ],
});

/**
 * Extracts 3D sphere line-segment vertex pairs [x1, y1, z1, x2, y2, z2, ...]
 * from an RFC 7946 GeoJSON FeatureCollection for a single Three.js LineSegments draw call.
 */
export function extractGeoJsonLineSegments(
  featureCollection = WORLD_GEOJSON,
  { radius = 1.72, layer = null } = {}
) {
  const out = [];
  const features = Array.isArray(featureCollection?.features) ? featureCollection.features : [];

  const pushChain = (ring) => {
    if (!Array.isArray(ring) || ring.length < 2) return;
    let prev = null;
    for (let i = 0; i < ring.length; i += 1) {
      const coord = ring[i];
      if (!Array.isArray(coord) || coord.length < 2) continue;
      const lon = Number(coord[0]);
      const lat = Number(coord[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      const pt = latLonTo3D(lat, lon, { radius, projection: 'globe' });
      if (prev) {
        out.push(prev[0], prev[1], prev[2], pt[0], pt[1], pt[2]);
      }
      prev = pt;
    }
  };

  for (const feat of features) {
    if (layer && feat?.properties?.layer !== layer) continue;
    const geom = feat?.geometry;
    if (!geom) continue;
    if (geom.type === 'LineString') {
      pushChain(geom.coordinates);
    } else if (geom.type === 'MultiLineString' || geom.type === 'Polygon') {
      for (const ring of geom.coordinates || []) {
        pushChain(ring);
      }
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates || []) {
        for (const ring of poly || []) {
          pushChain(ring);
        }
      }
    }
  }

  return out;
}

/**
 * Computes summary counts for the embedded GeoJSON layers.
 */
export function getGeoJsonStats(featureCollection = WORLD_GEOJSON) {
  const features = Array.isArray(featureCollection?.features) ? featureCollection.features : [];
  let countryFeatures = 0;
  let stateFeatures = 0;
  for (const f of features) {
    if (f?.properties?.layer === 'state') stateFeatures += 1;
    else countryFeatures += 1;
  }
  return {
    totalFeatures: features.length,
    countryFeatures,
    stateFeatures,
  };
}
