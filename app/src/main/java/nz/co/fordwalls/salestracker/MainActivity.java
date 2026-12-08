package nz.co.fordwalls.salestracker;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.graphics.Color;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.Toast;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import org.json.JSONObject;
import org.json.JSONArray;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.Canvas;
import android.graphics.pdf.PdfDocument;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView web;
    private AppUpdater updater;
    private AtomicFile data, previous;
    private static final int EXPORT=41, IMPORT=42, LIMIT=10*1024*1024, RECEIPT=43;
    private String pendingReceipt;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if(state!=null)pendingReceipt=state.getString("pendingReceipt");
        data = new AtomicFile(new File(getFilesDir(), "ledger.json"));
        previous = new AtomicFile(new File(getFilesDir(), "previous.json"));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16,25,35));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16,25,35));
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        root.setOnApplyWindowInsetsListener((v,insets)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
            } else { v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom()); }
            return insets;
        });
        getWindow().setStatusBarColor(Color.rgb(16,25,35));
        getWindow().setNavigationBarColor(Color.rgb(16,25,35));
        getWindow().getDecorView().setSystemUiVisibility(0);
        setContentView(root);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false);
        s.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){return true;}
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(),"Native");
        web.loadUrl("file:///android_asset/index.html");
        updater=new AppUpdater(this,()->{
            try{String raw=load(data);if(raw.isEmpty())throw new IOException("Ledger not saved yet");new JSONObject(raw);write(new AtomicFile(new File(getFilesDir(),"pre-update.json")),raw);}catch(Exception e){throw new IllegalStateException("Recovery copy failed: "+e.getMessage(),e);}
        });
        web.postDelayed(()->{if(!isFinishing()&&!isDestroyed())updater.startup();},1800);
    }
    private String read(InputStream in) throws IOException {
        try(InputStream stream=in; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192]; int n;
            while((n=stream.read(buf))!=-1){if(out.size()+n>LIMIT)throw new IOException("File exceeds 10 MB");out.write(buf,0,n);}
            return out.toString("UTF-8");
        }
    }
    private String load(AtomicFile f) throws IOException {
        if(!f.getBaseFile().exists()&&!new File(f.getBaseFile().getPath()+".bak").exists())return "";
        return read(f.openRead());
    }
    private void write(AtomicFile f,String value) throws IOException {
        FileOutputStream out=f.startWrite();
        try{out.write(value.getBytes(StandardCharsets.UTF_8));f.finishWrite(out);}
        catch(Exception e){f.failWrite(out);throw new IOException(e);}
    }
    private void notifyUser(String msg){runOnUiThread(()->Toast.makeText(this,msg,Toast.LENGTH_LONG).show());}
    private class Bridge {
        @JavascriptInterface public String load(){try{return MainActivity.this.load(data);}catch(Exception e){return "!ERROR! "+e.getMessage();}}
        @JavascriptInterface public synchronized String save(String value){
            try{
                if(value.getBytes(StandardCharsets.UTF_8).length>LIMIT)throw new IOException("Ledger too large");
                new JSONObject(value);
                String old=MainActivity.this.load(data);
                if(!old.isEmpty())write(previous,old);
                write(data,value);
                return "OK";
            }catch(Exception e){return "Save failed: "+e.getMessage();}
        }
        @JavascriptInterface public void exportBackup(){
            runOnUiThread(()->{
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE);
                i.putExtra(Intent.EXTRA_TITLE,"FW-Sales-Tracker-backup.json");startActivityForResult(i,EXPORT);
            });
        }
        @JavascriptInterface public void importBackup(){
            runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),IMPORT));
        }
        @JavascriptInterface public void updateSettings(){runOnUiThread(()->{if(updater!=null)updater.settings();});}
        @JavascriptInterface public void preUpdateBackup(){
            try{String value=MainActivity.this.load(new AtomicFile(new File(getFilesDir(),"pre-update.json")));if(value.isEmpty()){notifyUser("No pre-update recovery copy");return;}deliver(value);}
            catch(Exception e){notifyUser(e.getMessage());}
        }
        @JavascriptInterface public void shareReceipt(String text){
            runOnUiThread(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share receipt")));
        }
        @JavascriptInterface public void exportReceipt(String json){
            runOnUiThread(()->{
                try{
                    JSONObject r=new JSONObject(json);
                    if(json.length()>200000)throw new IOException("Receipt too large");
                    pendingReceipt=json;
                    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/pdf").addCategory(Intent.CATEGORY_OPENABLE);
                    i.putExtra(Intent.EXTRA_TITLE,r.getString("reference").replaceAll("[^A-Za-z0-9_-]","_")+".pdf");
                    startActivityForResult(i,RECEIPT);
                }catch(Exception e){notifyUser(e.getMessage());}
            });
        }
        @JavascriptInterface public void previousBackup(){
            try{String value=MainActivity.this.load(previous);if(value.isEmpty()){notifyUser("No previous recovery copy");return;}deliver(value);}
            catch(Exception e){notifyUser(e.getMessage());}
        }
    }
    private void deliver(String value){runOnUiThread(()->web.evaluateJavascript("window.receiveBackup("+JSONObject.quote(value)+")",null));}
    @Override protected void onSaveInstanceState(Bundle state){
        super.onSaveInstanceState(state);
        if(pendingReceipt!=null&&pendingReceipt.length()<50000)state.putString("pendingReceipt",pendingReceipt);
    }
    private void receiptPdf(OutputStream out,String raw) throws Exception{
        JSONObject document=new JSONObject(raw);
        JSONArray lines=document.getJSONArray("lines");
        String heading=document.optString("heading","Payment acknowledgement");
        PdfDocument pdf=new PdfDocument();
        try{
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
            int pageNo=0,y=800; PdfDocument.Page page=null; Canvas canvas=null;
            for(int i=0;i<lines.length();i++){
                String text=lines.getString(i).replace("\r"," ");
                for(String paragraph:text.split("\\n",-1)){
                    String remaining=paragraph;
                    do{
                        if(y>774){
                            if(page!=null)pdf.finishPage(page);
                            page=pdf.startPage(new PdfDocument.PageInfo.Builder(595,842,++pageNo).create());
                            canvas=page.getCanvas();
                            p.setColor(Color.rgb(16,25,35));canvas.drawRect(0,0,595,66,p);
                            p.setColor(Color.rgb(243,245,248));p.setTypeface(Typeface.create("serif",Typeface.BOLD));p.setTextSize(22);
                            p.setTextSize(heading.length()>25?15:21);
                            canvas.drawText("FW  |  "+heading,36,42,p);
                            p.setColor(Color.rgb(21,87,166));canvas.drawRect(36,78,559,80,p);
                            p.setColor(Color.DKGRAY);p.setTypeface(Typeface.DEFAULT);p.setTextSize(10);canvas.drawText("Page "+pageNo,505,815,p);
                            y=106;
                        }
                        p.setTypeface(Typeface.create(i==0?"serif":"sans-serif",i==0?Typeface.BOLD:Typeface.NORMAL));
                        p.setTextSize(i==0?17:11);p.setColor(Color.rgb(16,25,35));
                        int n=p.breakText(remaining,true,523,null);
                        if(remaining.length()>0&&n==0)n=1;
                        if(n<remaining.length()&&n>0&&Character.isHighSurrogate(remaining.charAt(n-1))&&n>1)n--;
                        int space=remaining.lastIndexOf(' ',Math.max(0,n-1));
                        if(n<remaining.length()&&space>0&&space>n/2)n=space;
                        canvas.drawText(remaining.substring(0,n),36,y,p); y+=i==0?25:17;
                        remaining=remaining.substring(n).replaceFirst("^\\s+", "");
                    }while(!remaining.isEmpty());
                }
            }
            if(page!=null)pdf.finishPage(page);
            pdf.writeTo(out);
        }finally{pdf.close();}
    }
    @Override protected void onActivityResult(int request,int result,Intent intent){
        super.onActivityResult(request,result,intent);
        if(request==51){if(updater!=null)updater.onPermissionResult();return;}
        if(result!=RESULT_OK||intent==null||intent.getData()==null)return;
        try{
            if(request==RECEIPT){
                if(pendingReceipt==null)throw new IOException("Receipt unavailable; generate it again");
                try(OutputStream out=getContentResolver().openOutputStream(intent.getData(),"wt")){
                    if(out==null)throw new IOException("Cannot open destination");receiptPdf(out,pendingReceipt);
                }
                pendingReceipt=null;notifyUser("Receipt PDF saved");
            }else if(request==EXPORT){
                String value=load(data);
                if(value.isEmpty())throw new IOException("No saved ledger yet");
                try(OutputStream out=getContentResolver().openOutputStream(intent.getData(),"wt")){
                    if(out==null)throw new IOException("Cannot open destination");
                    out.write(value.getBytes(StandardCharsets.UTF_8));
                }
                notifyUser("Backup exported");
            }else if(request==IMPORT)deliver(read(getContentResolver().openInputStream(intent.getData())));
        }catch(Exception e){notifyUser("File operation failed: "+e.getMessage());}
    }
}
