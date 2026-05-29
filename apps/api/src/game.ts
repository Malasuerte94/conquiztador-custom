import type { GameState } from '@conquizitdor/shared'

export const demoGameState: GameState = {
  players: [
    { id: 'blue', name: 'Dacia', color: '#2563eb', score: 120, capitalTerritoryId: null, capitalHp: 3, eliminated: false },
    { id: 'red', name: 'Carpati', color: '#dc2626', score: 105, capitalTerritoryId: null, capitalHp: 3, eliminated: false },
    { id: 'gold', name: 'Unirea', color: '#ca8a04', score: 98, capitalTerritoryId: null, capitalHp: 3, eliminated: false }
  ],
  turnPlayerId: 'blue',
  round: 1,
  territories: [
    { id: 'bucuresti', name: 'Muntenia', capital: 'Bucuresti', ownerId: null, defense: 3, points: 300, x: 6, y: 5, neighbors: ['arges', 'prahova', 'dobrogea', 'oltenia'] },
    { id: 'arges', name: 'Arges-Dambovita', capital: 'Pitesti', ownerId: null, defense: 2, points: 250, x: 5, y: 5, neighbors: ['bucuresti', 'prahova', 'brasov', 'transilvania-sud', 'oltenia'] },
    { id: 'transilvania-nord', name: 'Transilvania Nord', capital: 'Cluj-Napoca', ownerId: null, defense: 2, points: 250, x: 3, y: 2, neighbors: ['crisana', 'mures', 'transilvania-sud'] },
    { id: 'moldova-nord', name: 'Moldova Nord', capital: 'Iasi', ownerId: null, defense: 2, points: 250, x: 7, y: 2, neighbors: ['bucovina', 'moldova-sud', 'mures'] },
    { id: 'banat', name: 'Banat', capital: 'Timisoara', ownerId: null, defense: 2, points: 250, x: 1, y: 4, neighbors: ['crisana', 'oltenia', 'transilvania-sud'] },
    { id: 'dobrogea', name: 'Dobrogea', capital: 'Constanta', ownerId: null, defense: 1, points: 200, x: 8, y: 6, neighbors: ['bucuresti', 'galati'] },
    { id: 'brasov', name: 'Tara Barsei', capital: 'Brasov', ownerId: null, defense: 1, points: 200, x: 5, y: 4, neighbors: ['transilvania-sud', 'prahova', 'mures', 'arges'] },
    { id: 'transilvania-sud', name: 'Transilvania Sud', capital: 'Sibiu', ownerId: null, defense: 2, points: 250, x: 4, y: 4, neighbors: ['transilvania-nord', 'brasov', 'banat', 'arges'] },
    { id: 'prahova', name: 'Prahova', capital: 'Ploiesti', ownerId: null, defense: 1, points: 200, x: 6, y: 4, neighbors: ['brasov', 'bucuresti', 'moldova-sud', 'arges'] },
    { id: 'crisana', name: 'Crisana', capital: 'Oradea', ownerId: null, defense: 2, points: 250, x: 2, y: 2, neighbors: ['transilvania-nord', 'banat'] },
    { id: 'oltenia', name: 'Oltenia', capital: 'Craiova', ownerId: null, defense: 2, points: 250, x: 3, y: 6, neighbors: ['banat', 'bucuresti', 'arges'] },
    { id: 'bucovina', name: 'Bucovina', capital: 'Suceava', ownerId: null, defense: 3, points: 300, x: 6, y: 1, neighbors: ['moldova-nord', 'mures'] },
    { id: 'moldova-sud', name: 'Moldova Sud', capital: 'Bacau', ownerId: null, defense: 1, points: 200, x: 7, y: 3, neighbors: ['moldova-nord', 'prahova', 'galati'] },
    { id: 'mures', name: 'Mures', capital: 'Targu Mures', ownerId: null, defense: 1, points: 200, x: 5, y: 3, neighbors: ['transilvania-nord', 'moldova-nord', 'brasov', 'bucovina'] },
    { id: 'galati', name: 'Dunarea de Jos', capital: 'Galati', ownerId: null, defense: 2, points: 250, x: 8, y: 4, neighbors: ['moldova-sud', 'dobrogea'] }
  ]
}
