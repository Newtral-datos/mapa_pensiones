document.addEventListener("DOMContentLoaded", function() {
  // Registrar el protocolo PMTiles
  let protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  // Inicializar el mapa con MapLibre y mapa base CartoDB Positron
  const map = new maplibregl.Map({
    container: 'map',
    style: {
      version: 8,
      sources: {
        'carto-light': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
            'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
            'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png'
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors, © CARTO'
        }
      },
      layers: [
        {
          id: 'carto-light',
          type: 'raster',
          source: 'carto-light',
          minzoom: 0,
          maxzoom: 22
        }
      ]
    },
    center: [-3.7038, 40.4168],
    zoom: 5,
    minZoom: 4
  });

  // Controles de navegación
  map.addControl(new maplibregl.NavigationControl(), 'top-right');

  const LAYER_ID = 'pensiones_fill';
  const SOURCE_LAYER = 'mapa_pensiones_data';

  // Medias nacionales por tipo de pensión
  const MEDIA_NACIONAL = {
    INCAPACIDAD: 1253.18,
    JUBILACION: 1563.56,
    VIUDEDAD: 971.91,
    ORFANDAD: 549.89,
    TOTAL: 1363.36
  };

  // Rangos por tipo de pensión (min-max de los datos)
  const RANGOS = {
    TOTAL:       { min: 650,  max: 2200 },
    JUBILACION:  { min: 720,  max: 2600 },
    INCAPACIDAD: { min: 730,  max: 2200 },
    VIUDEDAD:    { min: 460,  max: 1600 },
    ORFANDAD:    { min: 290,  max: 1000 }
  };

  // Genera la expresión de color para un tipo de pensión
  function getColorExpression(tipo) {
    const campo = `${tipo}_MEDIA`;
    const r = RANGOS[tipo];
    const step = (r.max - r.min) / 5;

    return [
      'case',
      ['==', ['get', campo], 'S.E.'],
      '#d8d8d8',
      [
        'interpolate',
        ['linear'],
        ['to-number', ['get', campo], 0],
        r.min,              '#D2F7EC',
        r.min + step,       '#A3F2DA',
        r.min + step * 2,   '#7CECC7',
        r.min + step * 3,   '#01f3b3',
        r.min + step * 4,   '#00A983',
        r.max,              '#006C50'
      ]
    ];
  }

  // Formatear número: miles con punto, decimales con coma
  function formatNumber(value, decimals = 2) {
    if (!value || value === 'S.E.' || value === '-') return value;
    const num = parseFloat(String(value).replace(',', '.'));
    if (isNaN(num)) return value;

    const parts = num.toFixed(decimals).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decimals > 0 ? parts.join(',') : parts[0];
  }

  // Tipo de pensión actual
  let currentType = 'JUBILACION';

  // Actualizar leyenda
  function updateLegend(tipo) {
    const r = RANGOS[tipo];
    document.getElementById('legend-min').textContent = formatNumber(r.min, 0) + ' €';
    document.getElementById('legend-max').textContent = formatNumber(r.max, 0) + ' €';
  }

  map.on('load', function() {
    // Cargar datos desde PMTiles
    map.addSource('pensiones', {
      type: 'vector',
      url: 'pmtiles://mapa_pensiones_data.pmtiles'
    });

    // Capa de relleno
    map.addLayer({
      id: LAYER_ID,
      type: 'fill',
      source: 'pensiones',
      'source-layer': SOURCE_LAYER,
      paint: {
        'fill-color': getColorExpression(currentType),
        'fill-opacity': 0.7,
        'fill-outline-color': '#374151'
      }
    });

    // Popup para mostrar información
    const popup = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: true
    });

    // Mostrar tooltip al hacer clic
    map.on('click', LAYER_ID, function(e) {
      const props = e.features[0].properties;
      const municipio = props.MUNICIPIO || 'Desconocido';
      const provincia = props.PROVINCIA || '';
      const numero = props[`${currentType}_NUMERO`] || '-';
      const media = props[`${currentType}_MEDIA`] || '-';

      const tipoLabel = {
        TOTAL: 'Total',
        JUBILACION: 'Jubilación',
        INCAPACIDAD: 'Incapacidad',
        VIUDEDAD: 'Viudedad',
        ORFANDAD: 'Orfandad'
      };

      const esSecreto = numero === 'S.E.' || media === 'S.E.';
      const mediaNac = MEDIA_NACIONAL[currentType];
      const mediaNum = parseFloat(String(media).replace(',', '.'));
      const diferencia = mediaNum - mediaNac;
      const porcentaje = ((diferencia / mediaNac) * 100).toFixed(1);
      const signo = diferencia >= 0 ? '+' : '';
      const colorDif = diferencia >= 0 ? '#00A983' : '#dc2626';

      const importeHtml = esSecreto
        ? '<span style="background:#d8d8d8; padding:4px 8px; color:#666; border-radius:4px; display:inline-block;">Secreto estadístico</span>'
        : `<span style="background:#01f3b3; padding:4px 8px; color:black; box-shadow:0px 4px 18px rgba(0,0,0,0.08); border-radius:4px; display:inline-block; font-weight:600;">${formatNumber(media, 2)} €</span>`;

      const porcentajeFormateado = porcentaje.replace('.', ',');
      const comparacionHtml = esSecreto
        ? ''
        : `<div style="font-size:11px; color:${colorDif}; margin-top:4px;">
            ${signo}${porcentajeFormateado}% vs media nacional<br>
            <span style="color:#666;">(${formatNumber(mediaNac, 2)} €)</span>
          </div>`;

      popup
        .setLngLat(e.lngLat)
        .setHTML(`
          <div class="popup-title">${municipio} <span style="font-size:12px; color:#888; font-weight:400;">(${provincia})</span></div>
          <div class="popup-data">
            ${tipoLabel[currentType]}<br>
            <strong>${formatNumber(numero, 0)}</strong> pensiones
            <div style="margin-top:8px;">
              <div style="font-size:11px; color:#666; margin-bottom:3px;">Importe medio</div>
              ${importeHtml}
              ${comparacionHtml}
            </div>
          </div>
        `)
        .addTo(map);
    });

    // Cambiar cursor al pasar sobre los polígonos
    map.on('mouseenter', LAYER_ID, function() {
      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', LAYER_ID, function() {
      map.getCanvas().style.cursor = '';
    });

    // Botones de tipo de pensión
    const buttons = document.querySelectorAll('.pension-btn');
    buttons.forEach(btn => {
      btn.addEventListener('click', function() {
        buttons.forEach(b => b.classList.remove('active'));
        this.classList.add('active');
        currentType = this.dataset.type;
        map.setPaintProperty(LAYER_ID, 'fill-color', getColorExpression(currentType));
        updateLegend(currentType);
        popup.remove();
      });
    });

    // Inicializar leyenda
    updateLegend(currentType);

    // Geocoder con Nominatim (OpenStreetMap)
    const geocoderApi = {
      forwardGeocode: async (config) => {
        const features = [];
        try {
          const request = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(config.query)}&format=geojson&polygon_geojson=1&addressdetails=1&countrycodes=es&limit=5`;
          const response = await fetch(request);
          const geojson = await response.json();

          for (const feature of geojson.features) {
            let center;
            if (feature.bbox) {
              center = [
                feature.bbox[0] + (feature.bbox[2] - feature.bbox[0]) / 2,
                feature.bbox[1] + (feature.bbox[3] - feature.bbox[1]) / 2
              ];
            } else {
              center = feature.geometry.coordinates;
            }
            features.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: center },
              place_name: feature.properties.display_name,
              properties: feature.properties,
              text: feature.properties.display_name,
              place_type: ['place'],
              center: center
            });
          }
        } catch (e) {
          console.error('Error en geocoding:', e);
        }
        return { features };
      }
    };

    const geocoder = new MaplibreGeocoder(geocoderApi, {
      maplibregl: maplibregl,
      placeholder: 'Buscar ubicación...',
      showResultMarker: false,
      marker: false,
      flyTo: { zoom: 10, speed: 1.2 },
      minLength: 3,
      debounceSearch: 300,
      showResultsWhileTyping: true
    });

    document.getElementById('geocoder-container').appendChild(geocoder.onAdd(map));
  });
});
