export function outfit({feels, rain, uv, wind}) {
 const cold = feels < 5;
 const cool = feels >= 5 && feels < 12;
 const hot = feels >= 24;
 const items = cold ? ['An insulated coat', 'Warm knit layers', 'Gloves and a scarf', 'Closed, warm shoes'] : cool ? ['A warm jacket', 'A sweater and long trousers', 'Closed shoes and warm socks'] : hot ? ['A breathable cotton or linen top', 'Lightweight shorts or trousers', 'Comfortable light shoes'] : ['A light jacket', 'Comfortable trousers', 'Closed shoes'];
 if (rain >= 40) items.push('A waterproof outer layer and an umbrella');
 if (wind >= 25) items.push('A windproof outer layer; secure loose accessories');
 if (uv >= 3) items.push('A hat, sunglasses and sunscreen');
 return {title: cold ? 'Bundle up' : cool ? 'Warm layers are your friend' : hot ? 'Keep it light and breathable' : 'Light layers, ready to go', items};
}
