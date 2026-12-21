// Shared Indian city reference list used for region selection and map projection.
export const CITIES = [
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { name: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { name: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
  { name: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  { name: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  { name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { name: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  { name: 'Srinagar', state: 'Jammu & Kashmir', lat: 34.0837, lng: 74.7973 },
].map((c) => ({ ...c, region: `${c.name}, ${c.state}` }));

export function regionOf(city) {
  return `${city.name}, ${city.state}`;
}

export function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

export const REQUEST_TYPES = [
  { key: 'food', label: 'Food' },
  { key: 'water', label: 'Water' },
  { key: 'shelter', label: 'Shelter' },
  { key: 'medical', label: 'Medical help' },
  { key: 'supplies', label: 'Supplies' },
  { key: 'rescue', label: 'Rescue' },
];

export const INCIDENT_CATEGORIES = [
  { key: 'flood', label: 'Flood' },
  { key: 'fire', label: 'Fire' },
  { key: 'earthquake', label: 'Earthquake' },
  { key: 'heatwave', label: 'Heatwave' },
  { key: 'drought', label: 'Drought' },
  { key: 'medical', label: 'Medical emergency' },
  { key: 'infrastructure', label: 'Infrastructure damage' },
  { key: 'other', label: 'Other' },
];

export const ROLES = [
  { key: 'citizen', label: 'Citizen' },
  { key: 'volunteer', label: 'Volunteer' },
  { key: 'ngo', label: 'NGO' },
  { key: 'hospital', label: 'Hospital / clinic' },
  { key: 'shelter', label: 'Shelter / relief camp' },
  { key: 'coordinator', label: 'Emergency coordinator' },
];

export const PROVIDER_ROLES = ['ngo', 'hospital', 'shelter'];
export const RESOURCE_TYPES = ['food', 'water', 'shelter', 'medical', 'supplies', 'rescue'];
