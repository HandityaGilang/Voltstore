package id.voltstore.pegawai;
import android.app.*;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import android.view.ViewGroup;

public class MainActivity extends Activity {
 private WebView web;
 private String origin;
 @Override public void onCreate(Bundle state){super.onCreate(state);String saved=getPreferences(0).getString("server","");if(saved.isEmpty())configure();else open(saved);}
 private void configure(){
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(1);layout.setPadding(32,56,32,24);
  TextView title=new TextView(this);title.setText("VoltStore Pegawai\nMasukkan alamat HTTPS dari pemilik toko.");title.setTextSize(20);layout.addView(title);
  EditText url=new EditText(this);url.setSingleLine(true);url.setInputType(17);url.setHint("https://alamat-server");url.setText(getPreferences(0).getString("server",""));layout.addView(url);
  Button save=new Button(this);save.setText("Hubungkan");layout.addView(save);setContentView(layout);
  save.setOnClickListener(v->{String value=url.getText().toString().trim();Uri u=Uri.parse(value);if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getPort()!=-1){url.setError("Gunakan alamat HTTPS yang valid tanpa port");return;}String base="https://"+u.getHost();getPreferences(0).edit().putString("server",base).apply();open(base);});
 }
 private void open(String base){origin=base;LinearLayout layout=new LinearLayout(this);layout.setOrientation(1);Button settings=new Button(this);settings.setText("Muat ulang / Ubah server");layout.addView(settings);settings.setOnClickListener(v->new AlertDialog.Builder(this).setItems(new String[]{"Muat ulang","Ubah server"},(d,i)->{if(i==0)web.reload();else{CookieManager.getInstance().removeAllCookies(null);web.destroy();configure();}}).show());
  web=new WebView(this);layout.addView(web,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,0,1));setContentView(layout);
  web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(false);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){Uri u=request.getUrl();return !"https".equals(u.getScheme())||!origin.equals("https://"+u.getHost())||(u.getPort()!=-1&&u.getPort()!=443);}
   @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){if(request.isForMainFrame())Toast.makeText(MainActivity.this,"Server tidak terhubung. Periksa internet atau komputer rumah, lalu Muat ulang.",Toast.LENGTH_LONG).show();}
  });web.loadUrl(base);
 }
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
