(() => {
if (window.__chessHelperLoaded && chrome.runtime?.id) return;
  window.__chessHelperLoaded = true;
  setInterval(() => { if (!chrome.runtime?.id) return; try { chrome.runtime.sendMessage({ type: 'bg:keepalive' }, () => void chrome.runtime.lastError); } catch (e) {} }, 20000);
    let bookData = null, bookPromise = null, lastBoardState = null, lastFenState = null;
    // ---- BOOK-BEGIN (Polyglot opening book support; verified against python-chess)
    // The real Polyglot Random64 table.  The old code generated these numbers with an LCG, so no book
    // key ever matched and the book never produced a move.
    const POLY = [
        0x9D39247E33776D41n, 0x2AF7398005AAA5C7n, 0x44DB015024623547n, 0x9C15F73E62A76AE2n,
        0x75834465489C0C89n, 0x3290AC3A203001BFn, 0x0FBBAD1F61042279n, 0xE83A908FF2FB60CAn,
        0x0D7E765D58755C10n, 0x1A083822CEAFE02Dn, 0x9605D5F0E25EC3B0n, 0xD021FF5CD13A2ED5n,
        0x40BDF15D4A672E32n, 0x011355146FD56395n, 0x5DB4832046F3D9E5n, 0x239F8B2D7FF719CCn,
        0x05D1A1AE85B49AA1n, 0x679F848F6E8FC971n, 0x7449BBFF801FED0Bn, 0x7D11CDB1C3B7ADF0n,
        0x82C7709E781EB7CCn, 0xF3218F1C9510786Cn, 0x331478F3AF51BBE6n, 0x4BB38DE5E7219443n,
        0xAA649C6EBCFD50FCn, 0x8DBD98A352AFD40Bn, 0x87D2074B81D79217n, 0x19F3C751D3E92AE1n,
        0xB4AB30F062B19ABFn, 0x7B0500AC42047AC4n, 0xC9452CA81A09D85Dn, 0x24AA6C514DA27500n,
        0x4C9F34427501B447n, 0x14A68FD73C910841n, 0xA71B9B83461CBD93n, 0x03488B95B0F1850Fn,
        0x637B2B34FF93C040n, 0x09D1BC9A3DD90A94n, 0x3575668334A1DD3Bn, 0x735E2B97A4C45A23n,
        0x18727070F1BD400Bn, 0x1FCBACD259BF02E7n, 0xD310A7C2CE9B6555n, 0xBF983FE0FE5D8244n,
        0x9F74D14F7454A824n, 0x51EBDC4AB9BA3035n, 0x5C82C505DB9AB0FAn, 0xFCF7FE8A3430B241n,
        0x3253A729B9BA3DDEn, 0x8C74C368081B3075n, 0xB9BC6C87167C33E7n, 0x7EF48F2B83024E20n,
        0x11D505D4C351BD7Fn, 0x6568FCA92C76A243n, 0x4DE0B0F40F32A7B8n, 0x96D693460CC37E5Dn,
        0x42E240CB63689F2Fn, 0x6D2BDCDAE2919661n, 0x42880B0236E4D951n, 0x5F0F4A5898171BB6n,
        0x39F890F579F92F88n, 0x93C5B5F47356388Bn, 0x63DC359D8D231B78n, 0xEC16CA8AEA98AD76n,
        0x5355F900C2A82DC7n, 0x07FB9F855A997142n, 0x5093417AA8A7ED5En, 0x7BCBC38DA25A7F3Cn,
        0x19FC8A768CF4B6D4n, 0x637A7780DECFC0D9n, 0x8249A47AEE0E41F7n, 0x79AD695501E7D1E8n,
        0x14ACBAF4777D5776n, 0xF145B6BECCDEA195n, 0xDABF2AC8201752FCn, 0x24C3C94DF9C8D3F6n,
        0xBB6E2924F03912EAn, 0x0CE26C0B95C980D9n, 0xA49CD132BFBF7CC4n, 0xE99D662AF4243939n,
        0x27E6AD7891165C3Fn, 0x8535F040B9744FF1n, 0x54B3F4FA5F40D873n, 0x72B12C32127FED2Bn,
        0xEE954D3C7B411F47n, 0x9A85AC909A24EAA1n, 0x70AC4CD9F04F21F5n, 0xF9B89D3E99A075C2n,
        0x87B3E2B2B5C907B1n, 0xA366E5B8C54F48B8n, 0xAE4A9346CC3F7CF2n, 0x1920C04D47267BBDn,
        0x87BF02C6B49E2AE9n, 0x092237AC237F3859n, 0xFF07F64EF8ED14D0n, 0x8DE8DCA9F03CC54En,
        0x9C1633264DB49C89n, 0xB3F22C3D0B0B38EDn, 0x390E5FB44D01144Bn, 0x5BFEA5B4712768E9n,
        0x1E1032911FA78984n, 0x9A74ACB964E78CB3n, 0x4F80F7A035DAFB04n, 0x6304D09A0B3738C4n,
        0x2171E64683023A08n, 0x5B9B63EB9CEFF80Cn, 0x506AACF489889342n, 0x1881AFC9A3A701D6n,
        0x6503080440750644n, 0xDFD395339CDBF4A7n, 0xEF927DBCF00C20F2n, 0x7B32F7D1E03680ECn,
        0xB9FD7620E7316243n, 0x05A7E8A57DB91B77n, 0xB5889C6E15630A75n, 0x4A750A09CE9573F7n,
        0xCF464CEC899A2F8An, 0xF538639CE705B824n, 0x3C79A0FF5580EF7Fn, 0xEDE6C87F8477609Dn,
        0x799E81F05BC93F31n, 0x86536B8CF3428A8Cn, 0x97D7374C60087B73n, 0xA246637CFF328532n,
        0x043FCAE60CC0EBA0n, 0x920E449535DD359En, 0x70EB093B15B290CCn, 0x73A1921916591CBDn,
        0x56436C9FE1A1AA8Dn, 0xEFAC4B70633B8F81n, 0xBB215798D45DF7AFn, 0x45F20042F24F1768n,
        0x930F80F4E8EB7462n, 0xFF6712FFCFD75EA1n, 0xAE623FD67468AA70n, 0xDD2C5BC84BC8D8FCn,
        0x7EED120D54CF2DD9n, 0x22FE545401165F1Cn, 0xC91800E98FB99929n, 0x808BD68E6AC10365n,
        0xDEC468145B7605F6n, 0x1BEDE3A3AEF53302n, 0x43539603D6C55602n, 0xAA969B5C691CCB7An,
        0xA87832D392EFEE56n, 0x65942C7B3C7E11AEn, 0xDED2D633CAD004F6n, 0x21F08570F420E565n,
        0xB415938D7DA94E3Cn, 0x91B859E59ECB6350n, 0x10CFF333E0ED804An, 0x28AED140BE0BB7DDn,
        0xC5CC1D89724FA456n, 0x5648F680F11A2741n, 0x2D255069F0B7DAB3n, 0x9BC5A38EF729ABD4n,
        0xEF2F054308F6A2BCn, 0xAF2042F5CC5C2858n, 0x480412BAB7F5BE2An, 0xAEF3AF4A563DFE43n,
        0x19AFE59AE451497Fn, 0x52593803DFF1E840n, 0xF4F076E65F2CE6F0n, 0x11379625747D5AF3n,
        0xBCE5D2248682C115n, 0x9DA4243DE836994Fn, 0x066F70B33FE09017n, 0x4DC4DE189B671A1Cn,
        0x51039AB7712457C3n, 0xC07A3F80C31FB4B4n, 0xB46EE9C5E64A6E7Cn, 0xB3819A42ABE61C87n,
        0x21A007933A522A20n, 0x2DF16F761598AA4Fn, 0x763C4A1371B368FDn, 0xF793C46702E086A0n,
        0xD7288E012AEB8D31n, 0xDE336A2A4BC1C44Bn, 0x0BF692B38D079F23n, 0x2C604A7A177326B3n,
        0x4850E73E03EB6064n, 0xCFC447F1E53C8E1Bn, 0xB05CA3F564268D99n, 0x9AE182C8BC9474E8n,
        0xA4FC4BD4FC5558CAn, 0xE755178D58FC4E76n, 0x69B97DB1A4C03DFEn, 0xF9B5B7C4ACC67C96n,
        0xFC6A82D64B8655FBn, 0x9C684CB6C4D24417n, 0x8EC97D2917456ED0n, 0x6703DF9D2924E97En,
        0xC547F57E42A7444En, 0x78E37644E7CAD29En, 0xFE9A44E9362F05FAn, 0x08BD35CC38336615n,
        0x9315E5EB3A129ACEn, 0x94061B871E04DF75n, 0xDF1D9F9D784BA010n, 0x3BBA57B68871B59Dn,
        0xD2B7ADEEDED1F73Fn, 0xF7A255D83BC373F8n, 0xD7F4F2448C0CEB81n, 0xD95BE88CD210FFA7n,
        0x336F52F8FF4728E7n, 0xA74049DAC312AC71n, 0xA2F61BB6E437FDB5n, 0x4F2A5CB07F6A35B3n,
        0x87D380BDA5BF7859n, 0x16B9F7E06C453A21n, 0x7BA2484C8A0FD54En, 0xF3A678CAD9A2E38Cn,
        0x39B0BF7DDE437BA2n, 0xFCAF55C1BF8A4424n, 0x18FCF680573FA594n, 0x4C0563B89F495AC3n,
        0x40E087931A00930Dn, 0x8CFFA9412EB642C1n, 0x68CA39053261169Fn, 0x7A1EE967D27579E2n,
        0x9D1D60E5076F5B6Fn, 0x3810E399B6F65BA2n, 0x32095B6D4AB5F9B1n, 0x35CAB62109DD038An,
        0xA90B24499FCFAFB1n, 0x77A225A07CC2C6BDn, 0x513E5E634C70E331n, 0x4361C0CA3F692F12n,
        0xD941ACA44B20A45Bn, 0x528F7C8602C5807Bn, 0x52AB92BEB9613989n, 0x9D1DFA2EFC557F73n,
        0x722FF175F572C348n, 0x1D1260A51107FE97n, 0x7A249A57EC0C9BA2n, 0x04208FE9E8F7F2D6n,
        0x5A110C6058B920A0n, 0x0CD9A497658A5698n, 0x56FD23C8F9715A4Cn, 0x284C847B9D887AAEn,
        0x04FEABFBBDB619CBn, 0x742E1E651C60BA83n, 0x9A9632E65904AD3Cn, 0x881B82A13B51B9E2n,
        0x506E6744CD974924n, 0xB0183DB56FFC6A79n, 0x0ED9B915C66ED37En, 0x5E11E86D5873D484n,
        0xF678647E3519AC6En, 0x1B85D488D0F20CC5n, 0xDAB9FE6525D89021n, 0x0D151D86ADB73615n,
        0xA865A54EDCC0F019n, 0x93C42566AEF98FFBn, 0x99E7AFEABE000731n, 0x48CBFF086DDF285An,
        0x7F9B6AF1EBF78BAFn, 0x58627E1A149BBA21n, 0x2CD16E2ABD791E33n, 0xD363EFF5F0977996n,
        0x0CE2A38C344A6EEDn, 0x1A804AADB9CFA741n, 0x907F30421D78C5DEn, 0x501F65EDB3034D07n,
        0x37624AE5A48FA6E9n, 0x957BAF61700CFF4En, 0x3A6C27934E31188An, 0xD49503536ABCA345n,
        0x088E049589C432E0n, 0xF943AEE7FEBF21B8n, 0x6C3B8E3E336139D3n, 0x364F6FFA464EE52En,
        0xD60F6DCEDC314222n, 0x56963B0DCA418FC0n, 0x16F50EDF91E513AFn, 0xEF1955914B609F93n,
        0x565601C0364E3228n, 0xECB53939887E8175n, 0xBAC7A9A18531294Bn, 0xB344C470397BBA52n,
        0x65D34954DAF3CEBDn, 0xB4B81B3FA97511E2n, 0xB422061193D6F6A7n, 0x071582401C38434Dn,
        0x7A13F18BBEDC4FF5n, 0xBC4097B116C524D2n, 0x59B97885E2F2EA28n, 0x99170A5DC3115544n,
        0x6F423357E7C6A9F9n, 0x325928EE6E6F8794n, 0xD0E4366228B03343n, 0x565C31F7DE89EA27n,
        0x30F5611484119414n, 0xD873DB391292ED4Fn, 0x7BD94E1D8E17DEBCn, 0xC7D9F16864A76E94n,
        0x947AE053EE56E63Cn, 0xC8C93882F9475F5Fn, 0x3A9BF55BA91F81CAn, 0xD9A11FBB3D9808E4n,
        0x0FD22063EDC29FCAn, 0xB3F256D8ACA0B0B9n, 0xB03031A8B4516E84n, 0x35DD37D5871448AFn,
        0xE9F6082B05542E4En, 0xEBFAFA33D7254B59n, 0x9255ABB50D532280n, 0xB9AB4CE57F2D34F3n,
        0x693501D628297551n, 0xC62C58F97DD949BFn, 0xCD454F8F19C5126An, 0xBBE83F4ECC2BDECBn,
        0xDC842B7E2819E230n, 0xBA89142E007503B8n, 0xA3BC941D0A5061CBn, 0xE9F6760E32CD8021n,
        0x09C7E552BC76492Fn, 0x852F54934DA55CC9n, 0x8107FCCF064FCF56n, 0x098954D51FFF6580n,
        0x23B70EDB1955C4BFn, 0xC330DE426430F69Dn, 0x4715ED43E8A45C0An, 0xA8D7E4DAB780A08Dn,
        0x0572B974F03CE0BBn, 0xB57D2E985E1419C7n, 0xE8D9ECBE2CF3D73Fn, 0x2FE4B17170E59750n,
        0x11317BA87905E790n, 0x7FBF21EC8A1F45ECn, 0x1725CABFCB045B00n, 0x964E915CD5E2B207n,
        0x3E2B8BCBF016D66Dn, 0xBE7444E39328A0ACn, 0xF85B2B4FBCDE44B7n, 0x49353FEA39BA63B1n,
        0x1DD01AAFCD53486An, 0x1FCA8A92FD719F85n, 0xFC7C95D827357AFAn, 0x18A6A990C8B35EBDn,
        0xCCCB7005C6B9C28Dn, 0x3BDBB92C43B17F26n, 0xAA70B5B4F89695A2n, 0xE94C39A54A98307Fn,
        0xB7A0B174CFF6F36En, 0xD4DBA84729AF48ADn, 0x2E18BC1AD9704A68n, 0x2DE0966DAF2F8B1Cn,
        0xB9C11D5B1E43A07En, 0x64972D68DEE33360n, 0x94628D38D0C20584n, 0xDBC0D2B6AB90A559n,
        0xD2733C4335C6A72Fn, 0x7E75D99D94A70F4Dn, 0x6CED1983376FA72Bn, 0x97FCAACBF030BC24n,
        0x7B77497B32503B12n, 0x8547EDDFB81CCB94n, 0x79999CDFF70902CBn, 0xCFFE1939438E9B24n,
        0x829626E3892D95D7n, 0x92FAE24291F2B3F1n, 0x63E22C147B9C3403n, 0xC678B6D860284A1Cn,
        0x5873888850659AE7n, 0x0981DCD296A8736Dn, 0x9F65789A6509A440n, 0x9FF38FED72E9052Fn,
        0xE479EE5B9930578Cn, 0xE7F28ECD2D49EECDn, 0x56C074A581EA17FEn, 0x5544F7D774B14AEFn,
        0x7B3F0195FC6F290Fn, 0x12153635B2C0CF57n, 0x7F5126DBBA5E0CA7n, 0x7A76956C3EAFB413n,
        0x3D5774A11D31AB39n, 0x8A1B083821F40CB4n, 0x7B4A38E32537DF62n, 0x950113646D1D6E03n,
        0x4DA8979A0041E8A9n, 0x3BC36E078F7515D7n, 0x5D0A12F27AD310D1n, 0x7F9D1A2E1EBE1327n,
        0xDA3A361B1C5157B1n, 0xDCDD7D20903D0C25n, 0x36833336D068F707n, 0xCE68341F79893389n,
        0xAB9090168DD05F34n, 0x43954B3252DC25E5n, 0xB438C2B67F98E5E9n, 0x10DCD78E3851A492n,
        0xDBC27AB5447822BFn, 0x9B3CDB65F82CA382n, 0xB67B7896167B4C84n, 0xBFCED1B0048EAC50n,
        0xA9119B60369FFEBDn, 0x1FFF7AC80904BF45n, 0xAC12FB171817EEE7n, 0xAF08DA9177DDA93Dn,
        0x1B0CAB936E65C744n, 0xB559EB1D04E5E932n, 0xC37B45B3F8D6F2BAn, 0xC3A9DC228CAAC9E9n,
        0xF3B8B6675A6507FFn, 0x9FC477DE4ED681DAn, 0x67378D8ECCEF96CBn, 0x6DD856D94D259236n,
        0xA319CE15B0B4DB31n, 0x073973751F12DD5En, 0x8A8E849EB32781A5n, 0xE1925C71285279F5n,
        0x74C04BF1790C0EFEn, 0x4DDA48153C94938An, 0x9D266D6A1CC0542Cn, 0x7440FB816508C4FEn,
        0x13328503DF48229Fn, 0xD6BF7BAEE43CAC40n, 0x4838D65F6EF6748Fn, 0x1E152328F3318DEAn,
        0x8F8419A348F296BFn, 0x72C8834A5957B511n, 0xD7A023A73260B45Cn, 0x94EBC8ABCFB56DAEn,
        0x9FC10D0F989993E0n, 0xDE68A2355B93CAE6n, 0xA44CFE79AE538BBEn, 0x9D1D84FCCE371425n,
        0x51D2B1AB2DDFB636n, 0x2FD7E4B9E72CD38Cn, 0x65CA5B96B7552210n, 0xDD69A0D8AB3B546Dn,
        0x604D51B25FBF70E2n, 0x73AA8A564FB7AC9En, 0x1A8C1E992B941148n, 0xAAC40A2703D9BEA0n,
        0x764DBEAE7FA4F3A6n, 0x1E99B96E70A9BE8Bn, 0x2C5E9DEB57EF4743n, 0x3A938FEE32D29981n,
        0x26E6DB8FFDF5ADFEn, 0x469356C504EC9F9Dn, 0xC8763C5B08D1908Cn, 0x3F6C6AF859D80055n,
        0x7F7CC39420A3A545n, 0x9BFB227EBDF4C5CEn, 0x89039D79D6FC5C5Cn, 0x8FE88B57305E2AB6n,
        0xA09E8C8C35AB96DEn, 0xFA7E393983325753n, 0xD6B6D0ECC617C699n, 0xDFEA21EA9E7557E3n,
        0xB67C1FA481680AF8n, 0xCA1E3785A9E724E5n, 0x1CFC8BED0D681639n, 0xD18D8549D140CAEAn,
        0x4ED0FE7E9DC91335n, 0xE4DBF0634473F5D2n, 0x1761F93A44D5AEFEn, 0x53898E4C3910DA55n,
        0x734DE8181F6EC39An, 0x2680B122BAA28D97n, 0x298AF231C85BAFABn, 0x7983EED3740847D5n,
        0x66C1A2A1A60CD889n, 0x9E17E49642A3E4C1n, 0xEDB454E7BADC0805n, 0x50B704CAB602C329n,
        0x4CC317FB9CDDD023n, 0x66B4835D9EAFEA22n, 0x219B97E26FFC81BDn, 0x261E4E4C0A333A9Dn,
        0x1FE2CCA76517DB90n, 0xD7504DFA8816EDBBn, 0xB9571FA04DC089C8n, 0x1DDC0325259B27DEn,
        0xCF3F4688801EB9AAn, 0xF4F5D05C10CAB243n, 0x38B6525C21A42B0En, 0x36F60E2BA4FA6800n,
        0xEB3593803173E0CEn, 0x9C4CD6257C5A3603n, 0xAF0C317D32ADAA8An, 0x258E5A80C7204C4Bn,
        0x8B889D624D44885Dn, 0xF4D14597E660F855n, 0xD4347F66EC8941C3n, 0xE699ED85B0DFB40Dn,
        0x2472F6207C2D0484n, 0xC2A1E7B5B459AEB5n, 0xAB4F6451CC1D45ECn, 0x63767572AE3D6174n,
        0xA59E0BD101731A28n, 0x116D0016CB948F09n, 0x2CF9C8CA052F6E9Fn, 0x0B090A7560A968E3n,
        0xABEEDDB2DDE06FF1n, 0x58EFC10B06A2068Dn, 0xC6E57A78FBD986E0n, 0x2EAB8CA63CE802D7n,
        0x14A195640116F336n, 0x7C0828DD624EC390n, 0xD74BBE77E6116AC7n, 0x804456AF10F5FB53n,
        0xEBE9EA2ADF4321C7n, 0x03219A39EE587A30n, 0x49787FEF17AF9924n, 0xA1E9300CD8520548n,
        0x5B45E522E4B1B4EFn, 0xB49C3B3995091A36n, 0xD4490AD526F14431n, 0x12A8F216AF9418C2n,
        0x001F837CC7350524n, 0x1877B51E57A764D5n, 0xA2853B80F17F58EEn, 0x993E1DE72D36D310n,
        0xB3598080CE64A656n, 0x252F59CF0D9F04BBn, 0xD23C8E176D113600n, 0x1BDA0492E7E4586En,
        0x21E0BD5026C619BFn, 0x3B097ADAF088F94En, 0x8D14DEDB30BE846En, 0xF95CFFA23AF5F6F4n,
        0x3871700761B3F743n, 0xCA672B91E9E4FA16n, 0x64C8E531BFF53B55n, 0x241260ED4AD1E87Dn,
        0x106C09B972D2E822n, 0x7FBA195410E5CA30n, 0x7884D9BC6CB569D8n, 0x0647DFEDCD894A29n,
        0x63573FF03E224774n, 0x4FC8E9560F91B123n, 0x1DB956E450275779n, 0xB8D91274B9E9D4FBn,
        0xA2EBEE47E2FBFCE1n, 0xD9F1F30CCD97FB09n, 0xEFED53D75FD64E6Bn, 0x2E6D02C36017F67Fn,
        0xA9AA4D20DB084E9Bn, 0xB64BE8D8B25396C1n, 0x70CB6AF7C2D5BCF0n, 0x98F076A4F7A2322En,
        0xBF84470805E69B5Fn, 0x94C3251F06F90CF3n, 0x3E003E616A6591E9n, 0xB925A6CD0421AFF3n,
        0x61BDD1307C66E300n, 0xBF8D5108E27E0D48n, 0x240AB57A8B888B20n, 0xFC87614BAF287E07n,
        0xEF02CDD06FFDB432n, 0xA1082C0466DF6C0An, 0x8215E577001332C8n, 0xD39BB9C3A48DB6CFn,
        0x2738259634305C14n, 0x61CF4F94C97DF93Dn, 0x1B6BACA2AE4E125Bn, 0x758F450C88572E0Bn,
        0x959F587D507A8359n, 0xB063E962E045F54Dn, 0x60E8ED72C0DFF5D1n, 0x7B64978555326F9Fn,
        0xFD080D236DA814BAn, 0x8C90FD9B083F4558n, 0x106F72FE81E2C590n, 0x7976033A39F7D952n,
        0xA4EC0132764CA04Bn, 0x733EA705FAE4FA77n, 0xB4D8F77BC3E56167n, 0x9E21F4F903B33FD9n,
        0x9D765E419FB69F6Dn, 0xD30C088BA61EA5EFn, 0x5D94337FBFAF7F5Bn, 0x1A4E4822EB4D7A59n,
        0x6FFE73E81B637FB3n, 0xDDF957BC36D8B9CAn, 0x64D0E29EEA8838B3n, 0x08DD9BDFD96B9F63n,
        0x087E79E5A57D1D13n, 0xE328E230E3E2B3FBn, 0x1C2559E30F0946BEn, 0x720BF5F26F4D2EAAn,
        0xB0774D261CC609DBn, 0x443F64EC5A371195n, 0x4112CF68649A260En, 0xD813F2FAB7F5C5CAn,
        0x660D3257380841EEn, 0x59AC2C7873F910A3n, 0xE846963877671A17n, 0x93B633ABFA3469F8n,
        0xC0C0F5A60EF4CDCFn, 0xCAF21ECD4377B28Cn, 0x57277707199B8175n, 0x506C11B9D90E8B1Dn,
        0xD83CC2687A19255Fn, 0x4A29C6465A314CD1n, 0xED2DF21216235097n, 0xB5635C95FF7296E2n,
        0x22AF003AB672E811n, 0x52E762596BF68235n, 0x9AEBA33AC6ECC6B0n, 0x944F6DE09134DFB6n,
        0x6C47BEC883A7DE39n, 0x6AD047C430A12104n, 0xA5B1CFDBA0AB4067n, 0x7C45D833AFF07862n,
        0x5092EF950A16DA0Bn, 0x9338E69C052B8E7Bn, 0x455A4B4CFE30E3F5n, 0x6B02E63195AD0CF8n,
        0x6B17B224BAD6BF27n, 0xD1E0CCD25BB9C169n, 0xDE0C89A556B9AE70n, 0x50065E535A213CF6n,
        0x9C1169FA2777B874n, 0x78EDEFD694AF1EEDn, 0x6DC93D9526A50E68n, 0xEE97F453F06791EDn,
        0x32AB0EDB696703D3n, 0x3A6853C7E70757A7n, 0x31865CED6120F37Dn, 0x67FEF95D92607890n,
        0x1F2B1D1F15F6DC9Cn, 0xB69E38A8965C6B65n, 0xAA9119FF184CCCF4n, 0xF43C732873F24C13n,
        0xFB4A3D794A9A80D2n, 0x3550C2321FD6109Cn, 0x371F77E76BB8417En, 0x6BFA9AAE5EC05779n,
        0xCD04F3FF001A4778n, 0xE3273522064480CAn, 0x9F91508BFFCFC14An, 0x049A7F41061A9E60n,
        0xFCB6BE43A9F2FE9Bn, 0x08DE8A1C7797DA9Bn, 0x8F9887E6078735A1n, 0xB5B4071DBFC73A66n,
        0x230E343DFBA08D33n, 0x43ED7F5A0FAE657Dn, 0x3A88A0FBBCB05C63n, 0x21874B8B4D2DBC4Fn,
        0x1BDEA12E35F6A8C9n, 0x53C065C6C8E63528n, 0xE34A1D250E7A8D6Bn, 0xD6B04D3B7651DD7En,
        0x5E90277E7CB39E2Dn, 0x2C046F22062DC67Dn, 0xB10BB459132D0A26n, 0x3FA9DDFB67E2F199n,
        0x0E09B88E1914F7AFn, 0x10E8B35AF3EEAB37n, 0x9EEDECA8E272B933n, 0xD4C718BC4AE8AE5Fn,
        0x81536D601170FC20n, 0x91B534F885818A06n, 0xEC8177F83F900978n, 0x190E714FADA5156En,
        0xB592BF39B0364963n, 0x89C350C893AE7DC1n, 0xAC042E70F8B383F2n, 0xB49B52E587A1EE60n,
        0xFB152FE3FF26DA89n, 0x3E666E6F69AE2C15n, 0x3B544EBE544C19F9n, 0xE805A1E290CF2456n,
        0x24B33C9D7ED25117n, 0xE74733427B72F0C1n, 0x0A804D18B7097475n, 0x57E3306D881EDB4Fn,
        0x4AE7D6A36EB5DBCBn, 0x2D8D5432157064C8n, 0xD1E649DE1E7F268Bn, 0x8A328A1CEDFE552Cn,
        0x07A3AEC79624C7DAn, 0x84547DDC3E203C94n, 0x990A98FD5071D263n, 0x1A4FF12616EEFC89n,
        0xF6F7FD1431714200n, 0x30C05B1BA332F41Cn, 0x8D2636B81555A786n, 0x46C9FEB55D120902n,
        0xCCEC0A73B49C9921n, 0x4E9D2827355FC492n, 0x19EBB029435DCB0Fn, 0x4659D2B743848A2Cn,
        0x963EF2C96B33BE31n, 0x74F85198B05A2E7Dn, 0x5A0F544DD2B1FB18n, 0x03727073C2E134B1n,
        0xC7F6AA2DE59AEA61n, 0x352787BAA0D7C22Fn, 0x9853EAB63B5E0B35n, 0xABBDCDD7ED5C0860n,
        0xCF05DAF5AC8D77B0n, 0x49CAD48CEBF4A71En, 0x7A4C10EC2158C4A6n, 0xD9E92AA246BF719En,
        0x13AE978D09FE5557n, 0x730499AF921549FFn, 0x4E4B705B92903BA4n, 0xFF577222C14F0A3An,
        0x55B6344CF97AAFAEn, 0xB862225B055B6960n, 0xCAC09AFBDDD2CDB4n, 0xDAF8E9829FE96B5Fn,
        0xB5FDFC5D3132C498n, 0x310CB380DB6F7503n, 0xE87FBB46217A360En, 0x2102AE466EBB1148n,
        0xF8549E1A3AA5E00Dn, 0x07A69AFDCC42261An, 0xC4C118BFE78FEAAEn, 0xF9F4892ED96BD438n,
        0x1AF3DBE25D8F45DAn, 0xF5B4B0B0D2DEEEB4n, 0x962ACEEFA82E1C84n, 0x046E3ECAAF453CE9n,
        0xF05D129681949A4Cn, 0x964781CE734B3C84n, 0x9C2ED44081CE5FBDn, 0x522E23F3925E319En,
        0x177E00F9FC32F791n, 0x2BC60A63A6F3B3F2n, 0x222BBFAE61725606n, 0x486289DDCC3D6780n,
        0x7DC7785B8EFDFC80n, 0x8AF38731C02BA980n, 0x1FAB64EA29A2DDF7n, 0xE4D9429322CD065An,
        0x9DA058C67844F20Cn, 0x24C0E332B70019B0n, 0x233003B5A6CFE6ADn, 0xD586BD01C5C217F6n,
        0x5E5637885F29BC2Bn, 0x7EBA726D8C94094Bn, 0x0A56A5F0BFE39272n, 0xD79476A84EE20D06n,
        0x9E4C1269BAA4BF37n, 0x17EFEE45B0DEE640n, 0x1D95B0A5FCF90BC6n, 0x93CBE0B699C2585Dn,
        0x65FA4F227A2B6D79n, 0xD5F9E858292504D5n, 0xC2B5A03F71471A6Fn, 0x59300222B4561E00n,
        0xCE2F8642CA0712DCn, 0x7CA9723FBB2E8988n, 0x2785338347F2BA08n, 0xC61BB3A141E50E8Cn,
        0x150F361DAB9DEC26n, 0x9F6A419D382595F4n, 0x64A53DC924FE7AC9n, 0x142DE49FFF7A7C3Dn,
        0x0C335248857FA9E7n, 0x0A9C32D5EAE45305n, 0xE6C42178C4BBB92En, 0x71F1CE2490D20B07n,
        0xF1BCC3D275AFE51An, 0xE728E8C83C334074n, 0x96FBF83A12884624n, 0x81A1549FD6573DA5n,
        0x5FA7867CAF35E149n, 0x56986E2EF3ED091Bn, 0x917F1DD5F8886C61n, 0xD20D8C88C8FFE65Fn,
        0x31D71DCE64B2C310n, 0xF165B587DF898190n, 0xA57E6339DD2CF3A0n, 0x1EF6E6DBB1961EC9n,
        0x70CC73D90BC26E24n, 0xE21A6B35DF0C3AD7n, 0x003A93D8B2806962n, 0x1C99DED33CB890A1n,
        0xCF3145DE0ADD4289n, 0xD0E4427A5514FB72n, 0x77C621CC9FB3A483n, 0x67A34DAC4356550Bn,
        0xF8D626AAAF278509n,
    ];
    const POLY_PIECE = { p: 0, P: 1, n: 2, N: 3, b: 4, B: 5, r: 6, R: 7, q: 8, Q: 9, k: 10, K: 11 };
    function getPolyglotHash(fen) {
        const parts = fen.split(" "), rows = parts[0].split("/"), turn = parts[1], castling = parts[2], ep = parts[3];
        let hash = 0n;
        for (let r = 0; r < 8; r++) {
            let file = 0;
            for (const ch of rows[r]) {
                if (ch >= "1" && ch <= "8") file += parseInt(ch, 10);
                else { hash ^= POLY[64 * POLY_PIECE[ch] + (7 - r) * 8 + file]; file++; }
            }
        }
        if (castling.includes("K")) hash ^= POLY[768];
        if (castling.includes("Q")) hash ^= POLY[769];
        if (castling.includes("k")) hash ^= POLY[770];
        if (castling.includes("q")) hash ^= POLY[771];
        if (ep !== "-") {
            // only hashed when a pawn of the side to move stands next to the pawn that just double-pushed
            const f = ep.charCodeAt(0) - 97, pawnRow = turn === "w" ? 3 : 4, own = turn === "w" ? "P" : "p";
            const expand = (row) => { const out = []; for (const ch of row) { if (ch >= "1" && ch <= "8") for (let i = 0; i < +ch; i++) out.push("."); else out.push(ch); } return out; };
            const row = expand(rows[pawnRow]);
            if ((f > 0 && row[f - 1] === own) || (f < 7 && row[f + 1] === own)) hash ^= POLY[772 + f];
        }
        if (turn === "w") hash ^= POLY[780];
        return hash;
    }
    function lookupBook(view, fen) {
        const hash = getPolyglotHash(fen), n = Math.floor(view.byteLength / 16);
        let lo = 0, hi = n;                                   // entries are sorted by key: binary search
        while (lo < hi) { const mid = (lo + hi) >> 1; if (view.getBigUint64(mid * 16) < hash) lo = mid + 1; else hi = mid; }
        let best = null, bestWeight = -1;
        for (let i = lo; i < n && view.getBigUint64(i * 16) === hash; i++) {
            const weight = view.getUint16(i * 16 + 10);
            if (weight > bestWeight) { bestWeight = weight; best = view.getUint16(i * 16 + 8); }
        }
        if (best === null) return null;
        const to = best & 0x3F, from = (best >> 6) & 0x3F, promo = (best >> 12) & 7;
        const rows = fen.split(" ")[0].split("/"), pieceAt = (sq) => { let f = 0; for (const ch of rows[7 - (sq >> 3)]) { if (ch >= "1" && ch <= "8") f += +ch; else { if (f === (sq & 7)) return ch; f++; } } return "."; };
        let toSq = to;
        const mover = pieceAt(from);
        if (mover === "K" && from === 4 && (to === 7 || to === 0)) toSq = to === 7 ? 6 : 2;          // Polyglot stores castling as king-takes-rook
        if (mover === "k" && from === 60 && (to === 63 || to === 56)) toSq = to === 63 ? 62 : 58;
        const files = "abcdefgh", p = ["", "n", "b", "r", "q"][promo] || "";
        return `${files[from & 7]}${(from >> 3) + 1}${files[toSq & 7]}${(toSq >> 3) + 1}${p}`;
    }
    // ---- BOOK-END

    function log(text) {
        console.log(text);
        try { chrome.runtime.sendMessage({ type: 'log', text }); } catch (e) {}
    }

    async function loadBook() {
        if (bookData) return;
        if (bookPromise) return bookPromise;
        bookPromise = (async () => {
            try {
                const res = await fetch(chrome.runtime.getURL("engine/gm2001.bin"), { cache: 'force-cache' });
                if (!res.ok) throw new Error("Book missing");
                bookData = new DataView(await res.arrayBuffer());
                log("[Chess Helper] ✅ Opening book loaded successfully.");
            } catch (e) {
                log("[Chess Helper] ⚠️ Opening book not found. Stockfish will analyze from move 1.");
            }
        })();
        return bookPromise;
    }

    function getBookMove(fen) {
        if (!bookData) return null;
        try { return lookupBook(bookData, fen); } catch (e) { return null; }
    }
    function findMove(oldGrid, newGrid) {
        const srcChanges = [], destChanges = [];
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
            if (oldGrid[r][c] === newGrid[r][c]) continue;
            const wasPiece = oldGrid[r][c] !== ".", isPiece = newGrid[r][c] !== ".";
            if (wasPiece && !isPiece) srcChanges.push({ r, c });
            else if (isPiece) destChanges.push({ r, c });
        }
        if (destChanges.length !== 1 || srcChanges.length === 0) return null;
        const dest = destChanges[0];
        let source;
        if (srcChanges.length === 1) source = srcChanges[0];
        else source = srcChanges.find(x => x.r !== dest.r && x.c !== dest.c) || srcChanges[0];
        const sq = (f, r) => String.fromCharCode(97 + f) + (8 - r);
        const piece = newGrid[dest.r][dest.c];
        const promo = (piece.toLowerCase() === "p" || piece === ".") ? "" : piece.toLowerCase();
        return sq(source.c, source.r) + sq(dest.c, dest.r) + promo;
    }
    const PIECE_LETTERS = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q", king: "k" }, POLL_MS = 40;
    let movetime = 800, arrowSpeed = 2, cachedEp = "-", cachedEpFen = null, castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
    let auto = false, brilliantMode = false, ponderEnabled = false, handledFen = null, candidateFen = null, stableTicks = 0, arrowFen = null, seq = 0, backoffUntil = 0, dead = false;
    let lastPonderFen = null, lastPonderMove = null, lastBoard = null;
    const parseTranslate = (el) => { const m = (el.getAttribute("style") || "").match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/); return m ? [parseFloat(m[1]), parseFloat(m[2])] : null; };
    const lichess = {
        name: "lichess", enabled: () => true, host: () => document.querySelector(".cg-wrap"),
        read() {
            const board = document.querySelector("cg-board");
            if (!board) return { error: "No board" };
            const sq = board.getBoundingClientRect().width / 8;
            if (!sq) return { error: "No size" };

            if (document.querySelector("piece.premove")) {
                return { error: "Premove active" };
            }

            const orientedBlack = !!document.querySelector(".cg-wrap.orientation-black");
            const grid = Array.from({ length: 8 }, () => Array(8).fill("."));
            board.querySelectorAll("piece").forEach((el) => {
                if (el.classList.contains("ghost") || el.classList.contains("fading")) return;
                const t = parseTranslate(el);
                if (!t) return;
                const col = Math.round(t[0] / sq), row = Math.round(t[1] / sq);
                const type = el.className.split(/\s+/).find((c) => PIECE_LETTERS[c]);
                if (!type || row < 0 || row > 7 || col < 0 || col > 7) return;
                grid[row][col] = el.classList.contains("white") ? PIECE_LETTERS[type].toUpperCase() : PIECE_LETTERS[type];
            });
            let moverIsWhite = null;
            board.querySelectorAll("square.last-move").forEach((el) => { const t = parseTranslate(el); if (!t) return; const ch = grid[Math.round(t[1] / sq)]?.[Math.round(t[0] / sq)]; if (ch && ch !== ".") moverIsWhite = ch === ch.toUpperCase(); });
            const std = orientedBlack ? grid.slice().reverse().map((r) => r.slice().reverse()) : grid;
            return { std, orientedBlack, moverIsWhite };
        },
    };
    const chesscom = {
        name: "chess.com", enabled: () => location.pathname.startsWith("/play") || location.pathname.startsWith("/game"), disabledReason: "Only Play/Games",
        board: () => document.querySelector("wc-chess-board") || document.querySelector("chess-board") || document.querySelector(".board"),
        host() { return this.board(); },
        read() {
            const b = this.board();
            if (!b) return { error: "No board" };
            const orientedBlack = b.classList.contains("flipped"), std = Array.from({ length: 8 }, () => Array(8).fill("."));
            let count = 0;
            b.querySelectorAll(".piece").forEach((el) => {
                const squareClass = [...el.classList].find((x) => /^square-[1-8][1-8]$/.test(x));
                const pieceClass = [...el.classList].find((x) => /^[wb][pnbrqk]$/.test(x));
                if (!squareClass || !pieceClass) return;
                const file = parseInt(squareClass[7], 10) - 1, rank = parseInt(squareClass[8], 10);
                std[8 - rank][file] = pieceClass[0] === "w" ? pieceClass[1].toUpperCase() : pieceClass[1];
                count++;
            });
            if (!count) return { error: "No pieces found" };
            let moverIsWhite = null;
            const occupied = new Set();
            b.querySelectorAll(".highlight").forEach((el) => {
                const squareClass = [...el.classList].find((x) => /^square-[1-8][1-8]$/.test(x));
                if (!squareClass) return;
                const file = parseInt(squareClass[7], 10) - 1, rank = parseInt(squareClass[8], 10);
                const ch = std[8 - rank][file];
                if (ch && ch !== ".") occupied.add(ch === ch.toUpperCase() ? "w" : "b");
            });
            if (occupied.size === 1) moverIsWhite = occupied.has("w");
            else if (occupied.size === 2) moverIsWhite = orientedBlack;
            return { std, orientedBlack, moverIsWhite };
        },
    };
    const adapter = location.hostname.endsWith("chess.com") ? chesscom : lichess;
    function readBoard() {
        if (!adapter.enabled()) return { error: adapter.disabledReason };
        const r = adapter.read();
        if (r.error) return r;
        const turn = r.moverIsWhite === null ? "w" : r.moverIsWhite ? "b" : "w";
        const fenBoard = r.std.map((row) => { let out = "", empty = 0; for (const ch of row) { if (ch === ".") empty++; else { if (empty) { out += empty; empty = 0; } out += ch; } } return out + (empty || ""); }).join("/");
        const flat = fenBoard.replace(/\d|\//g, "");
        const valid = (flat.match(/K/g) || []).length === 1 && (flat.match(/k/g) || []).length === 1;
        if (fenBoard === "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR") castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
        if (r.std[7][4] !== "K") castlingRights.wK = castlingRights.wQ = false;
        if (r.std[7][7] !== "R") castlingRights.wK = false;
        if (r.std[7][0] !== "R") castlingRights.wQ = false;
        if (r.std[0][4] !== "k") castlingRights.bK = castlingRights.bQ = false;
        if (r.std[0][7] !== "r") castlingRights.bK = false;
        if (r.std[0][0] !== "r") castlingRights.bQ = false;
        let castlingStr = "";
        if (castlingRights.wK) castlingStr += "K"; if (castlingRights.wQ) castlingStr += "Q"; if (castlingRights.bK) castlingStr += "k"; if (castlingRights.bQ) castlingStr += "q";
        if (!castlingStr) castlingStr = "-";
        let epTarget = "-";
        if (lastBoardState && lastFenState !== fenBoard) {
            for (let c = 0; c < 8; c++) {
                if (lastBoardState[6][c] === "P" && r.std[4][c] === "P" && r.std[5][c] === ".") { epTarget = String.fromCharCode(97 + c) + "3"; cachedEp = epTarget; cachedEpFen = fenBoard; break; }
                if (lastBoardState[1][c] === "p" && r.std[3][c] === "p" && r.std[2][c] === ".") { epTarget = String.fromCharCode(97 + c) + "6"; cachedEp = epTarget; cachedEpFen = fenBoard; break; }
            }
        } else if (cachedEpFen === fenBoard) epTarget = cachedEp;
        if (lastFenState !== fenBoard) { lastBoardState = r.std.map(row => [...row]); lastFenState = fenBoard; }
        return { fenBoard, std: r.std, orientedBlack: r.orientedBlack, turn, fen: `${fenBoard} ${turn} ${castlingStr} ${epTarget} 0 1`, valid };
    }
    const SVGNS = "http://www.w3.org/2000/svg";
    function center(square, black) { const f = square.charCodeAt(0) - 97, r = parseInt(square[1], 10); return [black ? 7 - f : f, black ? r - 1 : 8 - r]; }
    function clearArrow() { document.getElementById("chess-helper-arrow")?.remove(); arrowFen = null; }
    function drawArrow(uci, black, fen, brilliant = false) {
        const accent = brilliant ? "251,191,36" : "34,197,94", instant = arrowSpeed === 0;
        let drawDur = 0, headDur = 0, headDelay = 0, pulseDur = 0;
        if (!instant) {
            if (arrowSpeed === 1) { drawDur = 0.16; headDur = 0.10; headDelay = 0.16; pulseDur = 1.2; }
            else if (arrowSpeed === 2) { drawDur = 0.28; headDur = 0.14; headDelay = 0.28; pulseDur = 1.6; }
            else { drawDur = 0.60; headDur = 0.24; headDelay = 0.60; pulseDur = 2.4; }
        }
        clearArrow();
        const wrap = adapter.host();
        if (!wrap) return;
        if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
        const [x1, y1] = center(uci.slice(0, 2), black), [x2, y2] = center(uci.slice(2, 4), black);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, px = -uy, py = ux;
        const tipX = x2 - ux * 0.05, tipY = y2 - uy * 0.05, baseX = tipX - ux * 0.60, baseY = tipY - uy * 0.60;
        const svg = document.createElementNS(SVGNS, "svg");
        svg.id = "chess-helper-arrow"; svg.setAttribute("viewBox", "0 0 8 8"); svg.dataset.move = uci;
        svg.setAttribute("style", "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:50;");
        const css = instant ? `#chess-helper-arrow .ch-pulse { display: none; } #chess-helper-arrow .ch-shaft { stroke-dasharray: none; stroke-dashoffset: 0; } #chess-helper-arrow .ch-head { opacity: 1; }` : `@keyframes chPulse { 0% { r:0.44; opacity:0.85; } 100% { r:0.82; opacity:0; } } @keyframes chDraw { from { stroke-dashoffset:12; } to { stroke-dashoffset:0; } } @keyframes chFade { to { opacity:1; } } #chess-helper-arrow .ch-pulse { animation: chPulse ${pulseDur}s ease-out infinite; } #chess-helper-arrow .ch-shaft { stroke-dasharray: 12; stroke-dashoffset: 12; animation: chDraw ${drawDur}s ease-out forwards; } #chess-helper-arrow .ch-head { opacity:0; animation: chFade ${headDur}s ease-out ${headDelay}s forwards; }`;
        svg.innerHTML = `<defs><linearGradient id="ch-grad" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${brilliant ? "#fbbf24" : "#4ade80"}"/><stop offset="100%" stop-color="${brilliant ? "#f59e0b" : "#10b981"}"/></linearGradient><filter id="ch-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.05" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><style>${css}</style></defs><g filter="url(#ch-glow)"><circle cx="${x1 + 0.5}" cy="${y1 + 0.5}" r="0.44" fill="rgba(${accent},0.18)" stroke="rgba(${accent},0.9)" stroke-width="0.06"/><circle class="ch-pulse" cx="${x1 + 0.5}" cy="${y1 + 0.5}" r="0.44" fill="none" stroke="rgba(${accent},0.7)" stroke-width="0.05"/><line class="ch-shaft" x1="${x1 + 0.5 + ux * 0.30}" y1="${y1 + 0.5 + uy * 0.30}" x2="${baseX + 0.5}" y2="${baseY + 0.5}" stroke="url(#ch-grad)" stroke-width="0.16" stroke-linecap="round"/><polygon class="ch-head" points="${tipX + 0.5},${tipY + 0.5} ${baseX + 0.5 + px * 0.36},${baseY + 0.5 + py * 0.36} ${baseX + 0.5 - px * 0.36},${baseY + 0.5 - py * 0.36}" fill="url(#ch-grad)" stroke="${brilliant ? "rgba(245,158,11,0.55)" : "rgba(16,185,129,0.45)"}" stroke-width="0.02" stroke-linejoin="round"/><circle cx="${x1 + 0.5}" cy="${y1 + 0.5}" r="0.10" fill="rgba(${accent},0.95)"/></g>`;
        wrap.appendChild(svg); arrowFen = fen;
    }
    function safeSendMessage(msg) { try { if (!chrome.runtime?.id) { dead = true; return Promise.resolve({ error: "dead" }); } return chrome.runtime.sendMessage(msg).catch((e) => { if (/invalidated/i.test(e.message || "")) dead = true; return { error: e.message }; }); } catch (e) { if (/invalidated/i.test(e.message || "")) dead = true; return Promise.resolve({ error: e.message }); } }
    async function analyze(fen, time = movetime) { try { const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Engine timeout")), time + 5000)); const message = safeSendMessage({ type: "bg:analyze", fen, movetime: time }); const r = await Promise.race([message, timeout]); return r || { error: "No response" }; } catch (e) { return { error: e.message }; } }
    async function analyzeMultiPV(fen, multipv, time = movetime) { try { const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Engine timeout")), time * 2 + 5000)); const message = safeSendMessage({ type: "bg:analyzeMultiPV", fen, multipv, movetime: time }); const r = await Promise.race([message, timeout]); return r || { error: "No response" }; } catch (e) { return { error: e.message }; } }
    function isSacrificeInLine(pv) { if (!pv) return false; const moves = pv.split(" ").filter((m) => m.length >= 4); if (moves.length < 2) return false; const target = moves[0].slice(2, 4); for (let i = 1; i < Math.min(moves.length, 8); i += 2) { if (moves[i].slice(2, 4) === target) return true; } return false; }
    async function huntBrilliant(st, time) {
        const r = await analyzeMultiPV(st.fen, 8, time);
        if (r.error || !r.lines || !r.lines.length) return { error: r.error || "No lines" };
        const bestScore = r.lines[0].score;
        if (bestScore >= 9980) return { bestmove: r.lines[0].pv.split(" ")[0], brilliant: false };
        for (const line of r.lines) { const move = line.pv.split(" ")[0]; if (move && isSacrificeInLine(line.pv) && line.score >= bestScore - 100) return { bestmove: move, brilliant: true }; }
        return { bestmove: r.lines[0].pv.split(" ")[0], brilliant: false };
    }
    async function suggestNow() {
        const st = readBoard();
        if (st.error) return { error: st.error };
        if (!st.valid) return { error: "Incomplete board" };
        await loadBook();
        const bookMove = getBookMove(st.fen);
        let r;
        if (bookMove && !brilliantMode) r = { bestmove: bookMove };
        else if (brilliantMode) r = await huntBrilliant(st, movetime);
        else r = await analyze(st.fen);
        if (r.error) return { error: r.error };
        handledFen = st.fen; lastPonderFen = null; lastPonderMove = (r.ponder && r.ponder !== "(none)") ? r.ponder : null; lastBoard = null;
        if (!r.bestmove || r.bestmove === "(none)") { clearArrow(); return { fen: st.fen, none: true }; }
        drawArrow(r.bestmove, st.orientedBlack, st.fen);
        return { fen: st.fen, bestmove: r.bestmove, turn: st.turn, ours: st.turn === (st.orientedBlack ? "b" : "w") };
    }
    async function tick() {
        if (dead) return;
        const st = readBoard();
        if (st.error || !st.valid) return;
        const userColor = st.orientedBlack ? "b" : "w";
        if (arrowFen && st.fen !== arrowFen) clearArrow();

        if (st.turn !== userColor) {
            const currentBoardHash = st.fenBoard + st.turn;
            if (ponderEnabled && movetime >= 150 && lastPonderMove && currentBoardHash !== lastPonderFen) {
                lastPonderFen = currentBoardHash; lastBoard = st.std;
                log("[Chess Helper] Opponent's turn. Sending ponder: " + lastPonderMove);
                safeSendMessage({ type: "bg:ponder", fen: st.fen, move: lastPonderMove, movetime });
            }
            candidateFen = st.fen; stableTicks = 0; return;
        }

        let isPonderHit = false;
        if (lastBoard && lastPonderMove) { if (findMove(lastBoard, st.std) === lastPonderMove) isPonderHit = true; }
        const requiredTicks = isPonderHit ? 1 : (movetime <= 500 ? 1 : 2);
        if (st.fen !== candidateFen) { candidateFen = st.fen; stableTicks = 0; return; }
        stableTicks++;
        if (stableTicks < requiredTicks) return;
        if ((!auto && !brilliantMode) || st.fen === handledFen || Date.now() < backoffUntil) return;
        handledFen = st.fen; const mine = ++seq;
        let currentTime = movetime;

        await loadBook();
        const bookMove = getBookMove(st.fen);
        let r;

        if (isPonderHit) {
            log("[Chess Helper] Ponder HIT! Fetching from engine immediately.");
            const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Ponder timeout")), 3000));
            const message = safeSendMessage({ type: "bg:ponderhit", movetime: currentTime });
            try { r = await Promise.race([message, timeout]); if (r.error || !r.bestmove) r = await analyze(st.fen, currentTime); }
            catch (e) { r = await analyze(st.fen, currentTime); }
        } else if (bookMove && !brilliantMode) {
            log("[Chess Helper] Book move found: " + bookMove);
            r = { bestmove: bookMove, brilliant: false };
        } else {
            r = brilliantMode ? await huntBrilliant(st, currentTime) : await analyze(st.fen, currentTime);
        }

        lastPonderFen = null; lastPonderMove = (r.ponder && r.ponder !== "(none)") ? r.ponder : null; lastBoard = null;
        if (mine !== seq) return;
        if (r.error) { log("[Chess Helper] Engine: " + r.error); handledFen = null; backoffUntil = Date.now() + 3000; return; }
        const now = readBoard();
        if (now.error || now.fen !== st.fen) { handledFen = null; return; }
        if (r.bestmove && r.bestmove !== "(none)") drawArrow(r.bestmove, st.orientedBlack, st.fen, !!r.brilliant);
    }
    setInterval(tick, POLL_MS);
    function warm() { if (adapter.enabled()) try { safeSendMessage({ type: "bg:warmup" }).catch(() => {}); } catch (e) {} }
    chrome.storage.local.get({ auto: false, movetime: 800, brilliantMode: false, arrowSpeed: 2, ponder: false }).then((v) => {
        ponderEnabled = !!v.ponder; auto = !!v.auto; movetime = v.movetime; brilliantMode = !!v.brilliantMode; arrowSpeed = v.arrowSpeed !== undefined ? v.arrowSpeed : 2;
        if (auto || brilliantMode) warm();
    });
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.ponder) ponderEnabled = !!changes.ponder.newValue;
        if (changes.movetime) { movetime = changes.movetime.newValue; handledFen = null; }
        if (changes.arrowSpeed) arrowSpeed = changes.arrowSpeed.newValue !== undefined ? changes.arrowSpeed.newValue : 2;
        if (changes.brilliantMode) { brilliantMode = !!changes.brilliantMode.newValue; handledFen = null; seq++; }
        if (changes.auto) { auto = !!changes.auto.newValue; handledFen = null; seq++; }
        if (auto || brilliantMode) warm(); else clearArrow();
    });
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg.type === "ping") sendResponse({ ok: true });
        if (msg.type === "suggest-now") { suggestNow().then(sendResponse); return true; }
    });
})();
