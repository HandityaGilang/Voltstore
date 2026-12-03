export function renderAppHtml(html,variant='simple',demo=false){
 if(variant!=='simple')return html;
 return html.replace('<title>Maju Electric</title>',demo?'<title>Maju Electric · Preview</title>':'<title>Maju Electric</title>')
  .replace('</head>','<link rel="stylesheet" href="/simple.css"></head>')
  .replace('<body>','<body class="simple-ui">')
  .replace('</body>','<script defer src="/simple.js"></script>'+(demo?'<script defer src="/demo-login.js"></script>':'')+'</body>');
}
