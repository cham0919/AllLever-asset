import com.alllever.asset.PayParser;
// 12/26 결제 알림 읽기 규칙 시험: javac -encoding UTF-8 -d /tmp/ppt android/app/src/main/java/com/alllever/asset/PayParser.java tools/qa/pay-parser/PayParserTest.java && java -cp /tmp/ppt PayParserTest
public class PayParserTest {
  static int bad=0;
  static void t(String card, String title, String text, long amt, String m, String c, boolean cancel){
    PayParser.Pay p = PayParser.parse(card, title, text);
    boolean ok = amt<0 ? p==null : (p!=null && p.amt==amt && p.merchant.equals(m) && p.card.equals(c) && p.cancel==cancel);
    if(!ok){bad++; System.out.println("✗ "+text.replace("\n","/")+" → "+(p==null?"null":p.amt+"|"+p.merchant+"|"+p.card+"|"+p.cancel));}
    else System.out.println("✓ "+text.replace("\n","/").substring(0,Math.min(40,text.length())));
  }
  public static void main(String[] a){
    t("신한카드","신한카드","[Web발신] 신한카드(1234)승인 홍길동 72,490원(일시불)11/29 20:19 (주)이마트 누적120,190원",72490,"(주)이마트","신한카드",false);
    t("KB국민카드","KB Pay","KB국민카드6009승인\n김*형님\n65,000원 일시불\n10/18 10:48\n신세계 하남점\n누적 1,234,000원",65000,"신세계 하남점","KB국민카드",false);
    // 12/26 우리카드 카카오 알림톡 형식(실제 캡처의 줄 모양만 따르고 이름·카드번호·금액·가게·시각은 바꿈)
    t("","우리카드","[우리카드 이용 안내]\n우리(1234)승인\n홍*동님\n52,000원 일시불\n12/01 12:00\nOO식당",52000,"OO식당","우리카드",false);
    t("","우리카드","카드승인금액\n52,000원\n[우리카드 이용 안내]\n우리(1234)승인\n홍*동님\n52,000원 일시불\n12/01 12:00\nOO식당\n채널 추가하고 이 채널의 마케팅 메시지 등을 카카오톡으로 받기",52000,"OO식당","우리카드",false);
    t("삼성카드","삼성카드","삼성0000승인 홍*동\n4,500원 일시불\n12/26 12:00 스타벅스\n누적9,900원",4500,"스타벅스","삼성카드",false);
    t("롯데카드","롯데카드","[Web발신] 올리브영\n12,800원 승인\n홍*동 롯데1234\n일시불 11/10 09:27\n누적 300,000원",12800,"올리브영","롯데카드",false);
    t("현대카드","현대카드","[현대카드] 승인 홍*동님 8,900원 일시불 03/06 11:00 올리브영",8900,"올리브영","현대카드",false);
    t("신한카드","신한카드","신한카드(1234)승인취소 홍길동 72,490원 11/29 21:00 (주)이마트",72490,"(주)이마트","신한카드",true);
    t("삼성카드","삼성카드","삼성1234해외승인 이** USD 10.99 02/16 06:15 AMZNMktpUS",-1,"","",false);
    t("신한카드","신한카드","[신한카드] 12월 결제예정금액 1,234,000원 안내",-1,"","",false);
    t("신한카드","신한카드","인증번호 [123456] 신한카드 결제를 위해 입력하세요",-1,"","",false);
    t("","신한카드","신한카드(5678)승인 김*수 15,000원(일시불)12/26 13:10 김밥천국",15000,"김밥천국","신한카드",false);
    if(bad>0){System.out.println(bad+" fail");System.exit(1);} System.out.println("all ok");
  }
}
