export function renderAppHtml(html,variant='simple',demo=false){
 if(variant!=='simple')return html;
 return html.replace('<title>VoltStore</title>',demo?'<title>VoltStore · Preview</title>':'<title>VoltStore</title>')
  .replace('</head>','<link rel="stylesheet" href="/simple.css"></head>')
  .replace('<body>','<body class="simple-ui">')
  .replace('</body>','<script defer src="/simple.js"></script>'+(demo?'<script defer src="/demo-login.js"></script>':'')+'</body>');
}
