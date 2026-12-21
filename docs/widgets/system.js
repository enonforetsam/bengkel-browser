  /* Phosphor Duotone, via @iconify-json/ph 1.2.2. https://github.com/phosphor-icons/core
MIT License

Copyright (c) 2023 Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
  */
  const whMarks={
    "Book": "<g fill=\"currentColor\"><path d=\"M232 56v144h-72a32 32 0 0 0-32 32V88a32 32 0 0 1 32-32Z\" opacity=\".2\"/><path d=\"M232 48h-72a40 40 0 0 0-32 16a40 40 0 0 0-32-16H24a8 8 0 0 0-8 8v144a8 8 0 0 0 8 8h72a24 24 0 0 1 24 24a8 8 0 0 0 16 0a24 24 0 0 1 24-24h72a8 8 0 0 0 8-8V56a8 8 0 0 0-8-8M96 192H32V64h64a24 24 0 0 1 24 24v112a39.8 39.8 0 0 0-24-8m128 0h-64a39.8 39.8 0 0 0-24 8V88a24 24 0 0 1 24-24h64ZM160 88h40a8 8 0 0 1 0 16h-40a8 8 0 0 1 0-16m48 40a8 8 0 0 1-8 8h-40a8 8 0 0 1 0-16h40a8 8 0 0 1 8 8m0 32a8 8 0 0 1-8 8h-40a8 8 0 0 1 0-16h40a8 8 0 0 1 8 8\"/></g>",
    "Ideas": "<g fill=\"currentColor\"><path d=\"M208 104a79.86 79.86 0 0 1-30.59 62.92A24.29 24.29 0 0 0 168 186v6a8 8 0 0 1-8 8H96a8 8 0 0 1-8-8v-6a24.11 24.11 0 0 0-9.3-19A79.87 79.87 0 0 1 48 104.45C47.76 61.09 82.72 25 126.07 24A80 80 0 0 1 208 104\" opacity=\".2\"/><path d=\"M176 232a8 8 0 0 1-8 8H88a8 8 0 0 1 0-16h80a8 8 0 0 1 8 8m40-128a87.55 87.55 0 0 1-33.64 69.21A16.24 16.24 0 0 0 176 186v6a16 16 0 0 1-16 16H96a16 16 0 0 1-16-16v-6a16 16 0 0 0-6.23-12.66A87.59 87.59 0 0 1 40 104.49C39.74 56.83 78.26 17.14 125.88 16A88 88 0 0 1 216 104m-16 0a72 72 0 0 0-73.74-72c-39 .92-70.47 33.39-70.26 72.39a71.65 71.65 0 0 0 27.64 56.3A32 32 0 0 1 96 186v6h64v-6a32.15 32.15 0 0 1 12.47-25.35A71.65 71.65 0 0 0 200 104m-16.11-9.34a57.6 57.6 0 0 0-46.56-46.55a8 8 0 0 0-2.66 15.78c16.57 2.79 30.63 16.85 33.44 33.45A8 8 0 0 0 176 104a9 9 0 0 0 1.35-.11a8 8 0 0 0 6.54-9.23\"/></g>",
    "Team": "<g fill=\"currentColor\"><path d=\"M136 108a52 52 0 1 1-52-52a52 52 0 0 1 52 52\" opacity=\".2\"/><path d=\"M117.25 157.92a60 60 0 1 0-66.5 0a95.83 95.83 0 0 0-47.22 37.71a8 8 0 1 0 13.4 8.74a80 80 0 0 1 134.14 0a8 8 0 0 0 13.4-8.74a95.83 95.83 0 0 0-47.22-37.71M40 108a44 44 0 1 1 44 44a44.05 44.05 0 0 1-44-44m210.14 98.7a8 8 0 0 1-11.07-2.33A79.83 79.83 0 0 0 172 168a8 8 0 0 1 0-16a44 44 0 1 0-16.34-84.87a8 8 0 1 1-5.94-14.85a60 60 0 0 1 55.53 105.64a95.83 95.83 0 0 1 47.22 37.71a8 8 0 0 1-2.33 11.07\"/></g>",
    "Work": "<g fill=\"currentColor\"><path d=\"M224 118.31V200a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8v-81.69A191.14 191.14 0 0 0 128 144a191.1 191.1 0 0 0 96-25.69\" opacity=\".2\"/><path d=\"M104 112a8 8 0 0 1 8-8h32a8 8 0 0 1 0 16h-32a8 8 0 0 1-8-8m128-40v128a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16V72a16 16 0 0 1 16-16h40v-8a24 24 0 0 1 24-24h48a24 24 0 0 1 24 24v8h40a16 16 0 0 1 16 16M96 56h64v-8a8 8 0 0 0-8-8h-48a8 8 0 0 0-8 8ZM40 72v41.62A184.1 184.1 0 0 0 128 136a184 184 0 0 0 88-22.39V72Zm176 128v-68.37A200.25 200.25 0 0 1 128 152a200.2 200.2 0 0 1-88-20.36V200z\"/></g>",
    "Code": "<g fill=\"currentColor\"><path d=\"m240 128l-48 40H64l-48-40l48-40h128Z\" opacity=\".2\"/><path d=\"M69.12 94.15L28.5 128l40.62 33.85a8 8 0 1 1-10.24 12.29l-48-40a8 8 0 0 1 0-12.29l48-40a8 8 0 0 1 10.24 12.3m176 27.7l-48-40a8 8 0 1 0-10.24 12.3L227.5 128l-40.62 33.85a8 8 0 1 0 10.24 12.29l48-40a8 8 0 0 0 0-12.29m-82.39-89.37a8 8 0 0 0-10.25 4.79l-64 176a8 8 0 0 0 4.79 10.26A8.1 8.1 0 0 0 96 224a8 8 0 0 0 7.52-5.27l64-176a8 8 0 0 0-4.79-10.25\"/></g>",
    "Star": "<g fill=\"currentColor\"><path d=\"m229.06 108.79l-48.7 42l14.88 62.79a8.4 8.4 0 0 1-12.52 9.17L128 189.09l-54.72 33.65a8.4 8.4 0 0 1-12.52-9.17l14.88-62.79l-48.7-42A8.46 8.46 0 0 1 31.73 94l63.91-5.2l24.62-59.6a8.36 8.36 0 0 1 15.48 0l24.62 59.6l63.91 5.2a8.46 8.46 0 0 1 4.79 14.79\" opacity=\".2\"/><path d=\"M239.18 97.26A16.38 16.38 0 0 0 224.92 86l-59-4.76l-22.78-55.09a16.36 16.36 0 0 0-30.27 0L90.11 81.23L31.08 86a16.46 16.46 0 0 0-9.37 28.86l45 38.83L53 211.75a16.38 16.38 0 0 0 24.5 17.82l50.5-31.08l50.53 31.08A16.4 16.4 0 0 0 203 211.75l-13.76-58.07l45-38.83a16.43 16.43 0 0 0 4.94-17.59m-15.34 5.47l-48.7 42a8 8 0 0 0-2.56 7.91l14.88 62.8a.37.37 0 0 1-.17.48c-.18.14-.23.11-.38 0l-54.72-33.65a8 8 0 0 0-8.38 0l-54.72 33.67c-.15.09-.19.12-.38 0a.37.37 0 0 1-.17-.48l14.88-62.8a8 8 0 0 0-2.56-7.91l-48.7-42c-.12-.1-.23-.19-.13-.5s.18-.27.33-.29l63.92-5.16a8 8 0 0 0 6.72-4.94l24.62-59.61c.08-.17.11-.25.35-.25s.27.08.35.25L153 91.86a8 8 0 0 0 6.75 4.92l63.92 5.16c.15 0 .24 0 .33.29s0 .4-.16.5\"/></g>",
    "Steps": "<g fill=\"currentColor\"><path d=\"M216 64v128H104V64Z\" opacity=\".2\"/><path d=\"M224 128a8 8 0 0 1-8 8H104a8 8 0 0 1 0-16h112a8 8 0 0 1 8 8M104 72h112a8 8 0 0 0 0-16H104a8 8 0 0 0 0 16m112 112H104a8 8 0 0 0 0 16h112a8 8 0 0 0 0-16M43.58 55.16L48 52.94V104a8 8 0 0 0 16 0V40a8 8 0 0 0-11.58-7.16l-16 8a8 8 0 0 0 7.16 14.32m36.19 101.56a23.73 23.73 0 0 0-9.6-15.95a24.86 24.86 0 0 0-34.11 4.7a23.6 23.6 0 0 0-3.57 6.46a8 8 0 1 0 15 5.47a7.8 7.8 0 0 1 1.18-2.13a8.76 8.76 0 0 1 12-1.59a7.9 7.9 0 0 1 3.26 5.32a7.64 7.64 0 0 1-1.57 5.78a1 1 0 0 0-.08.11l-28.69 38.32A8 8 0 0 0 40 216h32a8 8 0 0 0 0-16H56l19.08-25.53a23.47 23.47 0 0 0 4.69-17.75\"/></g>",
    "Calendar": "<g fill=\"currentColor\"><path d=\"M216 48v40H40V48a8 8 0 0 1 8-8h160a8 8 0 0 1 8 8\" opacity=\".2\"/><path d=\"M208 32h-24v-8a8 8 0 0 0-16 0v8H88v-8a8 8 0 0 0-16 0v8H48a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16M72 48v8a8 8 0 0 0 16 0v-8h80v8a8 8 0 0 0 16 0v-8h24v32H48V48Zm136 160H48V96h160zm-68-76a12 12 0 1 1-12-12a12 12 0 0 1 12 12m44 0a12 12 0 1 1-12-12a12 12 0 0 1 12 12m-88 40a12 12 0 1 1-12-12a12 12 0 0 1 12 12m44 0a12 12 0 1 1-12-12a12 12 0 0 1 12 12m44 0a12 12 0 1 1-12-12a12 12 0 0 1 12 12\"/></g>",
    "Tasks": "<g fill=\"currentColor\"><path d=\"M208 48v168a8 8 0 0 1-8 8H56a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8h40a39.83 39.83 0 0 0-8 24v8h80v-8a39.83 39.83 0 0 0-8-24h40a8 8 0 0 1 8 8\" opacity=\".2\"/><path d=\"M168 152a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m-8-40H96a8 8 0 0 0 0 16h64a8 8 0 0 0 0-16m56-64v168a16 16 0 0 1-16 16H56a16 16 0 0 1-16-16V48a16 16 0 0 1 16-16h36.26a47.92 47.92 0 0 1 71.48 0H200a16 16 0 0 1 16 16M96 64h64a32 32 0 0 0-64 0m104-16h-26.75A47.9 47.9 0 0 1 176 64v8a8 8 0 0 1-8 8H88a8 8 0 0 1-8-8v-8a47.9 47.9 0 0 1 2.75-16H56v168h144Z\"/></g>",
    "Chart": "<g fill=\"currentColor\"><path d=\"M208 40v168h-56V40Z\" opacity=\".2\"/><path d=\"M224 200h-8V40a8 8 0 0 0-8-8h-56a8 8 0 0 0-8 8v40H96a8 8 0 0 0-8 8v40H48a8 8 0 0 0-8 8v64h-8a8 8 0 0 0 0 16h192a8 8 0 0 0 0-16M160 48h40v152h-40Zm-56 48h40v104h-40Zm-48 48h32v56H56Z\"/></g>",
    "File": "<g fill=\"currentColor\"><path d=\"M208 88h-56V32Z\" opacity=\".2\"/><path d=\"m213.66 82.34l-56-56A8 8 0 0 0 152 24H56a16 16 0 0 0-16 16v176a16 16 0 0 0 16 16h144a16 16 0 0 0 16-16V88a8 8 0 0 0-2.34-5.66M160 51.31L188.69 80H160ZM200 216H56V40h88v48a8 8 0 0 0 8 8h48zm-32-80a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m0 32a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8\"/></g>",
    "Clock": "<g fill=\"currentColor\"><path d=\"M224 128a96 96 0 1 1-96-96a96 96 0 0 1 96 96\" opacity=\".2\"/><path d=\"M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24m0 192a88 88 0 1 1 88-88a88.1 88.1 0 0 1-88 88m64-88a8 8 0 0 1-8 8h-56a8 8 0 0 1-8-8V72a8 8 0 0 1 16 0v48h48a8 8 0 0 1 8 8\"/></g>",
    "Receipt": "<g fill=\"currentColor\"><path d=\"M224 56v152l-32-16l-32 16l-32-16l-32 16l-32-16l-32 16V56a8 8 0 0 1 8-8h176a8 8 0 0 1 8 8\" opacity=\".2\"/><path d=\"M72 104a8 8 0 0 1 8-8h96a8 8 0 0 1 0 16H80a8 8 0 0 1-8-8m8 40h96a8 8 0 0 0 0-16H80a8 8 0 0 0 0 16m152-88v152a8 8 0 0 1-11.58 7.15L192 200.94l-28.42 14.21a8 8 0 0 1-7.16 0L128 200.94l-28.42 14.21a8 8 0 0 1-7.16 0L64 200.94l-28.42 14.21A8 8 0 0 1 24 208V56a16 16 0 0 1 16-16h176a16 16 0 0 1 16 16m-16 0H40v139.06l20.42-10.22a8 8 0 0 1 7.16 0L96 199.06l28.42-14.22a8 8 0 0 1 7.16 0L160 199.06l28.42-14.22a8 8 0 0 1 7.16 0L216 195.06Z\"/></g>",
    "Class": "<g fill=\"currentColor\"><path d=\"M192 80v96h-88a32 32 0 1 0-32-32h-8V80Z\" opacity=\".2\"/><path d=\"M216 40H40a16 16 0 0 0-16 16v144a16 16 0 0 0 16 16h13.39a8 8 0 0 0 7.23-4.57a48 48 0 0 1 86.76 0a8 8 0 0 0 7.23 4.57H216a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16M80 144a24 24 0 1 1 24 24a24 24 0 0 1-24-24m136 56h-56.57a64.4 64.4 0 0 0-28.83-26.16a40 40 0 1 0-53.2 0A64.4 64.4 0 0 0 48.57 200H40V56h176ZM56 96V80a8 8 0 0 1 8-8h128a8 8 0 0 1 8 8v96a8 8 0 0 1-8 8h-16a8 8 0 0 1 0-16h8V88H72v8a8 8 0 0 1-16 0\"/></g>",
    "Notebook": "<g fill=\"currentColor\"><path d=\"M80 40v176H48a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8Z\" opacity=\".2\"/><path d=\"M184 112a8 8 0 0 1-8 8h-64a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8m-8 24h-64a8 8 0 0 0 0 16h64a8 8 0 0 0 0-16m48-88v160a16 16 0 0 1-16 16H48a16 16 0 0 1-16-16V48a16 16 0 0 1 16-16h160a16 16 0 0 1 16 16M48 208h24V48H48Zm160 0V48H88v160z\"/></g>"
  };
  const whKey={
    study:'Calendar',week:'Calendar',social:'Calendar',availability:'Clock',due:'Tasks',handouts:'File',
    scope:'File',campaign:'Chart',reading:'Book',lesson:'Book',research:'Notebook',revision:'Ideas',
    classroom:'Steps',assessment:'Tasks',catchup:'Notebook',timetable:'Calendar',fees:'Receipt',
    review:'Code',tests:'Tasks',requests:'Steps',usage:'Chart',proofs:'Class',hours:'Clock',
    balance:'Receipt',orders:'Tasks',supplies:'Work',batches:'Steps',dues:'Receipt',sales:'Chart',
    leads:'Team',funnel:'Chart',brand:'Star',stock:'Work',receipts:'Receipt',pos:'Receipt',
    next:'Clock',tasks:'Tasks'
  };
  // Twelve unit cut-paper symbols, drawn at 2x. Main plate, spot ink and paper.
  const pixelMarks={
    calendar:['M1 2h10v9H1z','M1 2h10v3H1zM3 1h1v3H3zm5 0h1v3H8zM3 6h2v2H3zM6 6h1v1H6zM8 6h1v1H8zM6 8h1v1H6zM8 8h1v1H8z','M3 3h1v1H3zm5 0h1v1H8z'],
    sheet:['M2 1h6v2h2v8H2z','M2 1h6v3h2v7H2z','M3 2h4v3h2v5H3z','M4 5h3v1H4zm0 2h4v1H4z'],
    books:['M1 2h3v9H1zM5 1h3v10H5zM9 3h2v8H9z','M1 2h3v9H1zM9 3h2v8H9z','M2 4h1v1H2zM6 3h1v1H6zM2 9h1v1H2zm4 0h1v1H6z','M5 5h3v2H5z'],
    cards:['M1 1h8v7H1z','M3 4h8v7H3z','M4 5h6v5H4z','M5 6h4v1H5zm0 2h2v1H5z'],
    timeline:['M2 2h1v8H2zM5 1h6v2H5zm0 8h5v2H5z','M1 1h3v3H1zm0 7h3v3H1zM5 5h4v2H5z','','M1 5h3v2H1z'],
    roster:['M1 2h10v9H1z','M1 1h10v2H1zM2 4h2v2H2zm0 3h2v2H2z','M5 4h5v1H5zm0 3h5v1H5z','M6 5h3v1H6zm0 3h2v1H6z'],
    split:['M1 1h10v10H1z','M1 1h4v10H1zM7 1h4v2H7z','M2 3h2v2H2zm0 4h2v1H2zM5 1h1v10H5z','M7 5h4v4H7z'],
    bars:['M1 6h2v5H1zM5 4h2v7H5zM9 1h2v10H9z','M1 7h2v4H1zM5 5h2v6H5zM9 1h2v10H9z','','M5 4h2v3H5zM9 1h2v3H9z'],
    clock:['M3 1h6v1h1v1h1v6h-1v1H9v1H3v-1H2V9H1V3h1V2h1z','M5 3h1v3h3v1H5zM1 3h1v6H1zM2 9h1v1H2zM3 10h6v1H3zM9 9h1v1H9zM10 3h1v6h-1z','M3 2h6v1H3z','M5 5h2v2H5z'],
    code:['M1 1h10v10H1z','M1 1h10v2H1zM2 4h1v1H2zM3 5h1v1H3zM4 6h1v1H4zM3 7h1v1H3zM2 8h1v1H2z','M2 2h1v1H2zM4 2h1v1H4z','M6 8h4v1H6z'],
    box:['M1 2h10v9H1z','M1 2h4v3H1zm6 0h4v3H7zM1 6h10v5H1z','M2 8h3v1H2z','M5 2h2v5H5z'],
    receipt:['M2 1h8v9H2z','M2 1h8v2H2zM3 4h6v1H3zm0 2h4v1H3zM2 9h8v1H2zM2 10h2v1H2zm3 0h2v1H5zm3 0h2v1H8z','','M8 6h1v2H8z'],
    frame:['M1 1h10v10H1z','M1 7h1V6h1V5h1v1h1v1h1v1h1v1h1v1H1z','M7 3h2v2H7z','M6 8h1V7h1V6h1v1h1v1h1v2H6z'],
    till:['M3 1h6v4H3zM2 4h8v3H2zM1 7h10v4H1z','M3 1h6v2H3zM2 4h8v3H2zM1 8h10v3H1z','M3 5h1v1H3zm2 0h1v1H5zm2 0h1v1H7zM5 9h2v1H5z','M4 1h4v1H4z']
  };
  const pixelKeys={study:'calendar',week:'calendar',social:'calendar',availability:'calendar',due:'sheet',handouts:'sheet',scope:'sheet',campaign:'sheet',reading:'books',lesson:'books',research:'books',revision:'cards',classroom:'timeline',assessment:'roster',catchup:'cards',timetable:'split',fees:'receipt',review:'code',tests:'roster',requests:'timeline',usage:'bars',proofs:'frame',hours:'clock',balance:'receipt',orders:'calendar',supplies:'box',batches:'split',dues:'receipt',sales:'bars',leads:'roster',funnel:'bars',brand:'frame',stock:'box',receipts:'receipt',pos:'till',next:'clock',tasks:'roster'};
  // Both layers are present so changing themes never redraws a widget or loses its state.
  function whMark(key,fallback){
    const mark=whMarks[whKey[key]],plates=pixelMarks[pixelKeys[key]];
    if(!mark)return icon(fallback);
    const tones=['tint','accent','paper','ink'];
    const pixel=plates?'<g class="wh-pixel" shape-rendering="crispEdges" transform="scale(21.333333)">'+
      plates.map((d,i)=>d?'<path class="wh-'+tones[i]+'" d="'+d+'"/>':'').join('')+'</g>':'';
    return '<svg class="wh-mark" viewBox="0 0 256 256" aria-hidden="true">'+mark+pixel+'</svg>';
  }
  // Focus is a local reading mode. It never mutates the layout or its data.
  const widgetView={key:'',scroll:0};
  const widgetSymbols={study:'week',due:'file',classroom:'clock',assessment:'users',catchup:'book',
    handouts:'file',timetable:'week',availability:'clock',batches:'box',social:'week',
    supplies:'layers',stock:'box',scope:'file',proofs:'image',balance:'receipt',usage:'chart'};
  Object.assign(paths,{
    expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    more:'M4.5 12h.2m7.2 0h.2m7.2 0h.2',
    reduce:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5'
  });
  // Keep an emoji sequence (including joined families and flags) together.
  // The same check applies to keyboard input and to workspace backups.
  function whEmoji(value){
    if(typeof value!=='string'||value.length>32)return '';
    const text=value.trim();
    if(/^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)$/u.test(text))return text;
    if(!/^\p{Extended_Pictographic}/u.test(text))return '';
    const parts=typeof Intl.Segmenter==='function'
      ?new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text):text;
    return Array.from(parts).length===1?text:'';
  }
  const whDefaultTitle=(card,source)=>card.key==='tasks'&&source?modules.get(source).def[0]+' list':card.title;
  const whEmojiMark=emoji=>'<span class="wh-emoji" aria-hidden="true">'+esc(emoji)+'</span>';
  function whDefaultMark(key,w){
    return whMark(w.key,widgetSymbols[key]||w.symbol);
  }
  function whHeadingFields(key,w,cfg){
    const choices=[['','Original icon'],['📚','Books'],['✏️','Pencil'],['📅','Calendar'],
      ['🎯','Target'],['💡','Idea'],['⭐','Star'],['🚀','Rocket'],
      ['✅','Check mark'],['💻','Laptop'],['📊','Chart'],['🛒','Shopping cart'],
      ['💰','Money bag'],['🎨','Paint palette'],['🌱','Seedling'],['❤️','Heart']];
    const mark=whDefaultMark(key,w);
    const options=choices.map(([emoji,name])=>
      '<button type="button" data-emoji="'+emoji+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+
      (emoji===(cfg.emoji||''))+'">'+(emoji?whEmojiMark(emoji):mark)+'</button>').join('');
    return '<div class="wh-heading-editor"><div class="wh-fields">'+
      field('label','Title',w.title,40)+
      '<label>Emoji<span class="wh-input"><input name="emoji" type="text" value="'+esc(cfg.emoji||'')+
      '" placeholder=" " autocomplete="off" spellcheck="false" aria-describedby="wh-hint wh-error">'+mark+'</span></label></div>'+
      '<div class="wh-choices" role="group" aria-label="Widget icon">'+options+'</div>'+
      '<div class="wh-help"><small id="wh-hint">Pick an icon or paste an emoji.</small>'+
      button('wh-reset','','Reset heading','plain')+'</div>'+
      '<small id="wh-error" role="alert"></small></div>';
  }
  function whBindHeading(key){
    const editor=dialog.querySelector('.wh-heading-editor');
    const name=editor.querySelector('[name=label]'),emoji=editor.querySelector('[name=emoji]');
    const source=dialog.querySelector('[name=source]');
    const updateTitle=()=>{
      const automatic=!name.value.trim()||name.value===name.placeholder;
      name.placeholder=whDefaultTitle(cardFor(key),source?.value||'');
      if(automatic)name.value=name.placeholder;
    };
    updateTitle();
    source?.addEventListener('change',updateTitle);
    const sync=()=>{
      const value=emoji.value.trim();
      editor.querySelectorAll('[data-emoji]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.emoji===value)));
      editor.querySelector('#wh-error').textContent='';
      emoji.removeAttribute('aria-invalid');
    };
    editor.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if('whReset' in b.dataset)name.value=name.placeholder;
      emoji.value=b.dataset.emoji||'';
      sync();
    });
    emoji.addEventListener('input',sync);
    emoji.addEventListener('focus',()=>emoji.select());
    editor.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input')){
        e.preventDefault();
        setWidget(key);
      }
    });
    if(!narrow()){name.focus();name.select()}
  }
  function whHead(key,w){
    const label=esc(w.title),zoomed=widgetView.key===key;
    const source=w.sources[0]&&modules.get(w.sources[0])?.def[0];
    const open=esc(({cart:'Open basket',sheet:'Preview learner copy',stock:'Open inventory',week:'Open week',history:'Open sales',inventory:'Open inventory'})[w.action]||
      (w.action==='module'?'Open '+(source||'all work'):'Open '+w.title));
    const emoji=currentSettings()[key]?.emoji;
    const glyph=emoji?whEmojiMark(emoji):whDefaultMark(key,w);
    const mark=draft?`<span class="wh-heading-icon">${glyph}</span>`:
      `<button type="button" class="wh-heading-icon" data-wh-heading="${key}" aria-label="Edit title and emoji for ${label}" title="Edit title and emoji">${glyph}</button>`;
    const title=draft?label:`<button type="button" data-${w.action}="${esc(w.value)}" title="${open}"><span>${label}</span></button>`;
    const option=(action,symbol,text)=>`<button type="button" data-${action}="${key}">${icon(symbol)}${text}</button>`;
    const tools=draft?'':`<div class="wh-actions">
      <button type="button" class="tool" data-wh-focus="${key}" aria-label="${zoomed?'Exit focus':'Focus on '+label}" title="${zoomed?'Exit focus':'Focus on this widget'}">${icon(zoomed?'reduce':'expand')}</button>
      <button type="button" class="tool wh-trigger" aria-label="Options for ${label}" title="Widget options" aria-expanded="false" aria-controls="wh-list-${key}" data-wh-options="${key}">${icon('more')}</button>
      <div hidden class="wh-list" id="wh-list-${key}" role="group" aria-label="${label} options">
        <button type="button" data-wh-open="${key}">${icon('next')}${open}</button>
        ${option('settings','layout',w.key==='tasks'||key.startsWith('tasks-')?'Widget settings':'Edit title and emoji')}
        ${option('wh-move','grip','Move or resize')}
        ${option('wh-hide','minus','Remove from layout')}
      </div></div>`;
    return `<div class="widget-head">${mark}<h3 id="wh-title-${key}">${title}</h3>${tools}</div>`;
  }
  function whDeckOrder(cols){return laneOrder(layoutNow()).flatMap(i=>cols[i])}
  function whBack(){
    const key=widgetView.key;
    widgetView.key='';
    dashboard();
    work.querySelector('[data-wh-focus="'+key+'"]')?.focus({preventScroll:true});
    scrollTo({top:widgetView.scroll,behavior:'instant'});
  }
  function whFocus(key){
    if(!widgetView.key)widgetView.scroll=scrollY;
    widgetView.key=key;
    dashboard();scrollTo({top:0,behavior:'instant'});
    work.querySelector('[data-wh-back]')?.focus({preventScroll:true});
  }
  function whFocused(keys){
    const key=widgetView.key,i=keys.indexOf(key),w=describe(key);
    const switcher=(inc,symbol,label)=>{
      const dest=keys[(i+inc+keys.length)%keys.length];
      return tool('wh-next',dest,symbol,label+' · '+describe(dest).title);
    };
    return `<div class="wh-reader">
      <div class="wh-reader-bar">${button('wh-back','',icon('left')+'Back to '+esc(pageTitle(pageKey())),'plain')}
      ${keys.length>1?'<div>'+switcher(-1,'left','Previous widget')+'<span>'+ (i+1)+' / '+keys.length+'</span>'+switcher(1,'right','Next widget')+'</div>':''}</div>
      <div class="cc-reader" role="status">Focused on ${esc(w.title)}</div>${widget(key,0,0,1)}
    </div>`;
  }
  function whClose(returnFocus=false){
    const toggle=work.querySelector('[data-wh-options][aria-expanded=true]');
    if(!toggle)return;
    toggle.setAttribute('aria-expanded','false');
    toggle.nextElementSibling.hidden=true;
    if(returnFocus)toggle.focus({preventScroll:true});
  }
  // A wrapped action or a short viewport can leave less than a menu's height on both sides.
  function whPlace(toggle){
    const list=toggle.nextElementSibling,box=toggle.getBoundingClientRect();
    const above=box.top-12,below=innerHeight-box.bottom-12;
    const up=below<list.scrollHeight+4&&above>below;
    list.classList.toggle('wh-up',up);
    list.style.setProperty('--wh-room',Math.max(56,up?above:below)+'px');
  }
  window.addEventListener('resize',()=>{
    const toggle=work.querySelector('[data-wh-options][aria-expanded=true]');
    if(toggle)whPlace(toggle);
  });
  function whToggle(toggle){
    const expanded=toggle.getAttribute('aria-expanded')==='true';
    whClose();if(expanded)return;
    const list=toggle.nextElementSibling;
    list.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    list.scrollTop=0;
    whPlace(toggle);
    list.querySelector('button').focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.wh-actions'))whClose();
  });
  document.addEventListener('focusin',e=>{
    const menu=work.querySelector('.wh-list:not([hidden])');
    if(menu&&!menu.parentElement.contains(e.target))whClose();
  });
  work.addEventListener('keydown',e=>{
    const menu=e.target.closest('.wh-list');
    if(!menu)return;
    const opts=[...menu.querySelectorAll('button')];
    const i=opts.indexOf(e.target);
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();whClose(true);return}
    const pos={Home:0,End:opts.length-1,ArrowUp:(i+opts.length-1)%opts.length,ArrowDown:(i+1)%opts.length}[e.key];
    if(pos!==undefined){e.preventDefault();opts[pos].focus()}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&widgetView.key&&!document.querySelector('dialog[open]')&&work.querySelector('.wh-reader')&&!root.classList.contains('expanded')){
      e.preventDefault();whBack();
    }
  });
  work.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||draft)return;
    const d=b.dataset;
    if(d.whHeading)return widgetSettings(d.whHeading,true);
    if(d.whOptions)return whToggle(b);
    if(b.closest('.wh-list'))whClose(true);
    if(d.whOpen)return b.closest('.widget-head').querySelector('h3 button').click();
    if(d.whFocus)return widgetView.key?whBack():whFocus(d.whFocus);
    if(d.whNext)return whFocus(d.whNext);
    if('whBack' in d)return whBack();
    if(d.whMove||d.whHide){
      widgetView.key='';beginEdit();
      if(d.whMove){
        const pos=work.querySelector('[data-width="'+d.whMove+'"]');
        pos?.scrollIntoView({block:'center'});pos?.focus({preventScroll:true});
      }else{
        arrange(d.whHide,'remove');
        work.querySelector('[data-done]').focus();
        announce('Removed from the preview. Choose Done to save or Cancel to undo.');
      }
    }
  });
  // Standard lists are deliberately quiet. The count, date and next action
  // come from the selected source. Empty lists still have a way to add work.
  function deskList(key,card,rows,limit,src){
    const more=rows.length-limit;
    const plus=src?button('newin',src,icon('plus')+'Add task','wh-add'):p.modules.length?
      button('add','',icon('plus')+'Add task','wh-add'):button('modules','',icon('plus')+'Add a module','wh-add');
    const opens=src?moduleIndex(src):-1;
    return '<div class="wh-records">'+(rows.length?rows.slice(0,limit).map(r=>row(r)).join(''):
      '<p class="wh-empty">'+(key==='next'?'You have no open tasks.':'No tasks match this list yet.')+'</p>')+
      '<div class="wh-foot">'+plus+(more>0?button('module',opens,'View all '+icon('right'),'plain'):'')+'</div></div>';
  }
  function generalWidget(key,card){
    if(key==='next')return deskList(key,card,p.rows.filter(r=>r.stage!==2).sort(byDay),3);
    if(key==='week')return p.live?liveBody(key,card):card.body();
    const src=card.sources[0];
    const settings=currentSettings()[key]||{};
    const rows=rowsFor(src).filter(r=>!key.startsWith('tasks-')||settings.includeDone||r.stage!==2);
    return deskList(key,card,rows,settings.limit||4,src);
  }
  function whLibraryTabs(){
    return '<div class="wh-library-tabs" role="group" aria-label="Browse widgets">'+
      button('wh-category','widgets','Widgets','',true)+button('wh-category','lists','Task lists','',false)+
      button('wh-category','picked','Selected (0)','',false)+'</div>';
  }
  function whCategory(mode){
    gallery.category=mode;gallery.query='';gallery.area='all';
    get('search').value='';get('area').value='all';
    dialog.querySelectorAll('[data-wh-category]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.whCategory)));
    dialog.querySelector('.gallery-tools').hidden=mode==='picked';
    galleryResults();
    get('results').scrollTop=0;
  }
  function whPicks(items,installed){
    const {selected,mode,category}=gallery;
    const picked=category==='picked';
    const general=mode==='widgets';
    const selectedTab=dialog.querySelector('[data-wh-category="picked"]');
    if(selectedTab)selectedTab.textContent='Selected ('+selected.size+')';
    if(!items.length)return '<div class="wh-no-results"><b>'+(picked?'Nothing selected yet':'No matching tools')+'</b><p>'+
      (picked?'Choose widgets or task lists, then review them here.':'Try a shorter search or change the area.')+'</p></div>';
    const pick=w=>{
      const has=installed.includes(w.key),on=selected.has(w.key);
      const mark=general?whMark(w.key.startsWith('tasks-')?'tasks':w.key,w.symbol):icon(w.symbol);
      return `<button type="button" class="pick" data-pick="${w.key}" aria-pressed="${on}" ${has?'disabled':''}>
        ${mark}<span><b>${esc(w.title)}</b><small>${esc(w.help)}</small></span>
        ${has?'<small>Added</small>':icon(picked?'minus':on?'tick':'plus')}</button>`;
    };
    const groups=new Map();
    for(const w of items){
      const role=w.role||'any';
      if(!groups.has(role))groups.set(role,[]);
      groups.get(role).push(w);
    }
    return [...groups.entries()].map(([role,list])=>'<section class="wh-family"><h3>'+esc(areas[role])+
      '<span>'+list.length+'</span></h3><div>'+list.map(pick).join('')+'</div></section>').join('');
  }
  dialog.addEventListener('click',e=>{
    const category=e.target.closest('[data-wh-category]')?.dataset.whCategory;
    if(category&&gallery)whCategory(category);
  });
