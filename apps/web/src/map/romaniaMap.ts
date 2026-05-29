import roGeoJson from '../assets/ro.json'

interface GeoFeature {
  id: string | number
  properties: {
    id: string
    name: string
  }
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: number[][][] | number[][][][]
  }
}

interface GeoJson {
  features: GeoFeature[]
}

export interface CountyShape {
  id: string
  name: string
  territoryId: string
  paths: string[]
}

export interface LabelPosition {
  x: number
  y: number
}

const width = 920
const height = 700
const padding = 24

export const mapViewBox = `0 0 ${width} ${height}`

const countyToTerritory: Record<string, string> = {
  ROB: 'bucuresti',
  ROIF: 'bucuresti',
  ROGR: 'bucuresti',
  ROTR: 'bucuresti',

  ROAG: 'arges',
  RODB: 'arges',
  ROPH: 'prahova',

  RODJ: 'oltenia',
  ROGJ: 'oltenia',
  ROVL: 'oltenia',
  ROOT: 'oltenia',
  ROMH: 'oltenia',

  ROCT: 'dobrogea',
  ROTL: 'dobrogea',

  ROGL: 'galati',
  ROBR: 'galati',
  ROIL: 'galati',
  ROCL: 'galati',

  ROBC: 'moldova-sud',
  ROVN: 'moldova-sud',
  ROBZ: 'moldova-sud',
  ROVS: 'moldova-sud',

  ROIS: 'moldova-nord',
  RONT: 'moldova-nord',
  ROBT: 'moldova-nord',

  ROSV: 'bucovina',

  ROMS: 'mures',
  ROHR: 'mures',

  ROBV: 'brasov',
  ROCV: 'brasov',

  ROSB: 'transilvania-sud',
  ROAB: 'transilvania-sud',
  ROHD: 'transilvania-sud',

  ROCJ: 'transilvania-nord',
  ROBN: 'transilvania-nord',
  ROSJ: 'transilvania-nord',
  ROMM: 'transilvania-nord',
  ROSM: 'transilvania-nord',

  ROBH: 'crisana',
  ROAR: 'crisana',

  ROTM: 'banat',
  ROCS: 'banat'
}

const features = (roGeoJson as unknown as GeoJson).features
const allCoordinates = features.flatMap((feature) => ringsForFeature(feature).flat())
const longitudes = allCoordinates.map(([longitude]) => longitude)
const latitudes = allCoordinates.map(([, latitude]) => latitude)
const minLongitude = Math.min(...longitudes)
const maxLongitude = Math.max(...longitudes)
const minLatitude = Math.min(...latitudes)
const maxLatitude = Math.max(...latitudes)

export const countyShapes: CountyShape[] = features.map((feature) => ({
  id: feature.properties.id,
  name: feature.properties.name,
  territoryId: countyToTerritory[feature.properties.id] ?? 'bucuresti',
  paths: ringsForFeature(feature).map((ring) => ringToPath(ring))
}))

export const territoryLabelPositions: Record<string, LabelPosition> = buildTerritoryLabels()

function ringsForFeature(feature: GeoFeature) {
  if (feature.geometry.type === 'Polygon') {
    return feature.geometry.coordinates as number[][][]
  }

  return (feature.geometry.coordinates as number[][][][]).flat()
}

function project([longitude, latitude]: number[]) {
  const x = padding + ((longitude - minLongitude) / (maxLongitude - minLongitude)) * (width - padding * 2)
  const y = padding + ((maxLatitude - latitude) / (maxLatitude - minLatitude)) * (height - padding * 2)
  return [x, y]
}

function ringToPath(ring: number[][]) {
  return ring
    .map((point, index) => {
      const [x, y] = project(point)
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
    .concat(' Z')
}

function buildTerritoryLabels() {
  const pointsByTerritory = new Map<string, number[][]>()

  for (const feature of features) {
    const territoryId = countyToTerritory[feature.properties.id]
    if (!territoryId) continue
    const projectedPoints = ringsForFeature(feature).flat().map(project)
    pointsByTerritory.set(territoryId, [...(pointsByTerritory.get(territoryId) ?? []), ...projectedPoints])
  }

  return Object.fromEntries(
    [...pointsByTerritory.entries()].map(([territoryId, points]) => {
      const x = points.reduce((sum, point) => sum + point[0], 0) / points.length
      const y = points.reduce((sum, point) => sum + point[1], 0) / points.length
      return [territoryId, { x, y }]
    })
  )
}
