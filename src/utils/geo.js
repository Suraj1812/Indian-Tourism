export const parseWktPoint = (value = "") => {
  const match = value.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
  if (!match) return null;
  return {
    longitude: Number(match[1]),
    latitude: Number(match[2]),
  };
};

export const isIndiaCoordinate = ({ latitude, longitude }) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= 6 &&
  latitude <= 38 &&
  longitude >= 68 &&
  longitude <= 98;
