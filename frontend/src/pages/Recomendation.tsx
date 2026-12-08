import {
  Alert,
  Autocomplete,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Select,
   Checkbox,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
   Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Chip,
  Divider,
  CircularProgress,
 
} from "@mui/material";



import RecommendationsPanel from "../components/page_Mainapp/RecommendationsPanel";
import { useLocation } from "react-router-dom";
import RecommendationMediaUpload from "../components/common/RecommendationMediaUpload";
import { resolveRecommendationMedia } from "../components/common/RecommendationMediaButton";

import AdditionalPriceSection, {
  type AdditionalPriceField,
  type AdditionalToggleField,
} from "../components/page_Mainapp/AdditionalPriceSection";

import {
  useRef,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useReducer,
  startTransition,
  type MouseEvent,
} from "react";
import { FormHelperText } from "@mui/material";

import { useExpiryDates } from "../hooks/useExpiryDates";
import { useStockAutocomplete } from "../hooks/useStockAutocomplete";
import {
  UNDERLYING_STUDIES,
  buildPersonalizedStudyOptions,
  getStudiesByLabels,
  getStudiesByValues,
} from "../assets/UnderlyingStudy";

import { fetchUnderlyingStudyPreferences } from "../services/underlyingStudyPreferences.service";
import type { StudyOption } from "../assets/UnderlyingStudy";
import PriceSection, {
  type MainPriceField,
} from "../components/page_Mainapp/PriceSection";
import axios from "axios";
import RemarksField from "../components/page_Mainapp/RemarksField";
import { formatDefaultRaErrata, formatDefaultRaRecommendation, formatResearchCallMessage, type CallTemplate } from "../utils/researchCallTemplate.utils";
import { fetchResearchCallTemplates, fetchNamedResearchCallTemplates, type NamedResearchCallTemplate } from "../services/researchCallTemplate.service";
import RiskRewardSummary from "../components/page_Mainapp/RiskRewardSummary";
import PreviewChannelStatus from "../components/common/PreviewChannelStatus";
import { calculateCallRiskReward, calculatePerLotRiskReward, formatRiskReward } from "../utils/riskReward.utils";
import {
  fetchAudienceConnections,
  fetchAudienceGroups,
  type AudienceGroup,
} from "../services/audienceGroups.service";
import {
  clearRecommendationDraft,
  getRecommendationDraftStorageKey,
  loadRecommendationDraft,
  saveRecommendationDraft,
} from "../utils/recommendationDraft.utils";


const BUY_COLOR = "#22c55e";
const SELL_COLOR = "#ef4444";
const MAX_UNDERLYING_STUDY_LENGTH = 255;
const MAX_UNDERLYING_STUDIES = 20;

const expiryDateKey = (value: string | Date): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const savedStudySelections = (value: unknown): StudyOption[] =>
  typeof value === "string"
    ? value.split(",").map((label) => label.trim()).filter(Boolean).map((label) =>
        getStudiesByLabels([label])[0] || { label, value: `saved:${label.toLowerCase()}` }
      )
    : [];

const replaceCallDisclaimer = (message: string, disclaimer: string) => {
  const lines = message.split("\n");
  const simpleDisclaimerIndex = lines.findIndex(line => /^Disclaimer:/i.test(line.trim()));
  if (simpleDisclaimerIndex >= 0) {
    return [
      ...lines.slice(0, simpleDisclaimerIndex),
      `Disclaimer: ${disclaimer.trim()}`,
      ...lines.slice(simpleDisclaimerIndex + 1),
    ].join("\n").trim();
  }
  const disclaimerHeadingIndex = lines.findIndex(
    line => line.trim().toUpperCase() === "DISCLAIMER CUM DISCLOSURE:"
  );
  if (disclaimerHeadingIndex < 0) {
    return `${message.trim()}\n\nDISCLAIMER CUM DISCLOSURE:\n\n${disclaimer.trim()}`;
  }

  const sectionEndIndex = lines.findIndex((line, index) =>
    index > disclaimerHeadingIndex &&
    /^(Research Analyst:|SEBI Registration No:|Contact No:|Email ID:|Read Full Disclaimer \/ Disclosure at:)/i.test(line.trim())
  );
  const endIndex = sectionEndIndex < 0 ? lines.length : sectionEndIndex;
  return [
    ...lines.slice(0, disclaimerHeadingIndex + 1),
    "",
    disclaimer.trim(),
    "",
    ...lines.slice(endIndex),
  ].join("\n").trim();
};

const appendRiskReward = (message: string, ratio: number | null) =>
  ratio === null ? message : `${message}\n\nRisk : Reward: ${formatRiskReward(ratio)}`;

type PreparedResearchCallMessage = {
  message: string;
  templateVersion: number | null;
  templateSnapshot: unknown | null;
};

type RecommendationForm = {
  exchangeType: "NSE" | "BSE";
  action: "BUY" | "SELL";
  exchange: "STOCK" | "INDEX";
  callType: "Cash" | "Futures" | "Option Call" | "Option Put";
  tradeType: "Intraday" | "BTST" | "STBT" | "Short Term" | "Long Term";
  symbol: string;
  display_name: string;
  lotSize: string;
  entry: string;
  entryLow: string;
  entryUpper: string;
  target: string;
  target2: string;
  target3: string;
  stopLoss: string;
  stopLoss2: string;
  stopLoss3: string;
  expiry: string;
  holdingPeriod: string;
  rationale: string;
  remark: string;
  isAlgo: boolean;
  hasVestedInterest: boolean;
  underlyingStudy: StudyOption[];
  rangeEnabled: boolean;
  secondaryTargetEnabled: boolean;
  stopLoss2Enabled: boolean;
};





const getActionStyles = (current: "BUY" | "SELL", button: "BUY" | "SELL") => {
  const isActive = current === button;
  if (!isActive) return {};
  const color = button === "BUY" ? BUY_COLOR : SELL_COLOR;
  return {
    "&.Mui-selected": {
      backgroundColor: color,
      color: "#fff",
      "&:hover": { backgroundColor: color },
    },
  };
};

const NewRecommendation = () => {
    const location = useLocation();
    const dashboardInitiateCall = (location.state as { initiateCall?: { id?: string } } | null)?.initiateCall;
    const initiatedDashboardCallId = useRef<string | null>(null);
    const [raDetails, setRaDetails] = useState<any>(null);
    const draftStorageKey = useMemo(
      () => getRecommendationDraftStorageKey(localStorage.getItem("username")),
      []
    );
    const [restoredDraft] = useState(
      () => loadRecommendationDraft<RecommendationForm>(localStorage, draftStorageKey)
    );


const fetchRAMessageProfile = async () => {
  try {
    const token = localStorage.getItem("token");

    const res = await axios.get(
      `${import.meta.env.VITE_API_URL}/api/research/ra/message-profile`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setRaDetails(res.data.data);
  } catch (error) {
    console.error("Failed to fetch RA message profile:", error);
  }
};

  const getMissingFields = () => {
  const missing: string[] = [];

  if (!inputValue.trim()) missing.push("Script Name/Symbol");
  if (!form.action) missing.push("Action");
  if (!form.exchangeType) missing.push("Exchange Type");
  if (!form.exchange) missing.push("Market Type");
  if (!form.callType) missing.push("Call Type");
  if (!form.tradeType) missing.push("Trade Type");

  if (!form.entry) missing.push("Entry");
  if (!form.target) missing.push("Target");
  if (!form.stopLoss) missing.push("Stop Loss");

  if (form.callType !== "Cash" && !form.expiry) {
    missing.push("Expiry");
  }

  if (!form.rationale?.trim()) missing.push("Rationale");
  if (!isErrataMode && !form.underlyingStudy.length) {
    missing.push("Underlying Study");
  }

  if (form.rangeEnabled) {
    if (!form.entryLow) missing.push("Lower Entry");
    if (!form.entryUpper) missing.push("Upper Entry");
  }

  if (form.secondaryTargetEnabled) {
    if (!form.target2) missing.push("Target 2");
    if (!form.target3) missing.push("Target 3");
  }

  if (form.stopLoss2Enabled) {
    if (!form.stopLoss2) missing.push("Stop Loss 2");
    if (!form.stopLoss3) missing.push("Stop Loss 3");
  }

  return missing;
};

  //console.log("RENDER");
  const [underlyingStudyInput, setUnderlyingStudyInput] = useState("");

  const [isErrataMode, setIsErrataMode] = useState(restoredDraft?.isErrataMode ?? false);
  const [errataSourceId, setErrataSourceId] = useState<string | null>(restoredDraft?.errataSourceId ?? null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
const [isSubmitting, setIsSubmitting] = useState(false);
const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
const [groupMessageTemplates, setGroupMessageTemplates] = useState<NamedResearchCallTemplate[]>([]);
const [previewLoading, setPreviewLoading] = useState(false);
const [preparedPreview, setPreparedPreview] =
  useState<PreparedResearchCallMessage | null>(null);
const [pendingDraftPublish, setPendingDraftPublish] = useState<any | null>(null);
const [audienceGroups, setAudienceGroups] = useState<AudienceGroup[]>([]);
const [audienceMode, setAudienceMode] = useState<"ALL_CONNECTED" | "GROUPS">(restoredDraft?.audienceMode ?? "ALL_CONNECTED");
const [selectedAudienceGroupIds, setSelectedAudienceGroupIds] = useState<string[]>(restoredDraft?.selectedAudienceGroupIds ?? []);
const [audienceLoading, setAudienceLoading] = useState(true);
const [audienceError, setAudienceError] = useState("");
const [allAudienceCounts, setAllAudienceCounts] = useState({ clients: 0, brokers: 0, telegram: 0, whatsapp: 0 });

const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
const [versionHistory, setVersionHistory] = useState<any[]>([]);
const [historyLoading, setHistoryLoading] = useState(false);


const submittingRef = useRef(false);
const previewRequestRef = useRef(0);
const previewLoadingRef = useRef(false);

const [
  recentStudyOptions,
  setRecentStudyOptions,
] = useState<StudyOption[]>([]);

const [
  frequentStudyOptions,
  setFrequentStudyOptions,
] = useState<StudyOption[]>([]);



  const initialForm: RecommendationForm = {
    exchangeType: "NSE",
    action: "BUY",
    exchange: "STOCK",
    callType: "Cash",
    tradeType: "Intraday",
    symbol: "SYM",
    display_name: "",
    lotSize: "",
    entry: "",
    entryLow: "",
    entryUpper: "",
    target: "",
    target2: "",
    target3: "",
    stopLoss: "",
    stopLoss2: "",
    stopLoss3: "",
    expiry: "",
    holdingPeriod: "",
    rationale: "Overbought Condition",
    remark: "",
    isAlgo: false,
    hasVestedInterest: false,
    underlyingStudy: [],
    rangeEnabled: false,
    secondaryTargetEnabled: false,
    stopLoss2Enabled: false,
  };

 type FormAction =
  | {
      type: "SET_FIELD";
      field: keyof RecommendationForm;
      value: RecommendationForm[keyof RecommendationForm];
    }
  | {
      type: "TOGGLE_ADDITIONAL";
      field: AdditionalToggleField;
    }
  | {
      type: "SET_FORM";
      payload: Partial<RecommendationForm>;
    }
  | {
      type: "RESET";
    };

function formReducer(
  state: RecommendationForm,
  action: FormAction
): RecommendationForm {
  switch (action.type) {
  case "SET_FIELD":
  if (Object.is(state[action.field], action.value)) {
    return state;
  }

  return {
    ...state,
    [action.field]: action.value,
  };

    case "TOGGLE_ADDITIONAL":
      return {
        ...state,
        [action.field]: !state[action.field],
      };

    case "SET_FORM":
      return {
        ...state,
        ...action.payload,
      };

    case "RESET":
      return initialForm;

    default:
      return state;
  }
}

  const [form, dispatch] = useReducer(
    formReducer,
    restoredDraft?.form ? { ...initialForm, ...restoredDraft.form } : initialForm
  );
  const riskRewardRatio = calculateCallRiskReward({
    action: form.action,
    entry: form.entry,
    entryLow: form.entryLow,
    entryUpper: form.entryUpper,
    target: form.target,
    stopLoss: form.stopLoss,
    rangeEnabled: form.rangeEnabled,
  });
  const perLotRiskReward = calculatePerLotRiskReward({
    action: form.action,
    entry: form.entry,
    entryLow: form.entryLow,
    entryUpper: form.entryUpper,
    target: form.target,
    stopLoss: form.stopLoss,
    rangeEnabled: form.rangeEnabled,
  }, form.lotSize);
  const riskRewardReady = Boolean(
    form.target.trim() &&
    form.stopLoss.trim() &&
    (form.rangeEnabled
      ? form.entryLow.trim() && form.entryUpper.trim()
      : form.entry.trim())
  );
  const underlyingStudyText = form.underlyingStudy
    .map((study) => study.label)
    .join(", ");
  const underlyingStudyTooLong =
    underlyingStudyText.length > MAX_UNDERLYING_STUDY_LENGTH;
  const tooManyUnderlyingStudies =
    form.underlyingStudy.length > MAX_UNDERLYING_STUDIES;
  const selectedAudienceGroups = audienceGroups.filter(group => selectedAudienceGroupIds.includes(group.id));
  const resolveNamedTemplateForGroups = (groupIds: string[]) => {
    if (!groupIds.length) return { template: undefined as NamedResearchCallTemplate | undefined, conflict: false };
    const messageType = isErrataMode ? "ERRATA" : "NEW_CALL";
    const matches = groupIds.map(groupId => groupMessageTemplates.find(item => item.messageType === messageType && item.groupIds.includes(groupId)));
    const assigned = matches.filter((item): item is NamedResearchCallTemplate => Boolean(item));
    const uniqueTemplateIds = new Set(assigned.map(item => item.id));
    const conflict = assigned.length > 0 && (assigned.length !== groupIds.length || uniqueTemplateIds.size > 1);
    return { template: !conflict ? assigned[0] : undefined, conflict };
  };
  const resolvedAudienceTemplate = resolveNamedTemplateForGroups(selectedAudienceGroupIds);
  const hasGroupTemplateConflict = audienceMode === "GROUPS" && resolvedAudienceTemplate.conflict;
  const selectedCustomDisclaimerText = [...new Set(selectedAudienceGroups
    .map(group => group.customDisclaimer?.trim())
    .filter((disclaimer): disclaimer is string => Boolean(disclaimer)))].join("\n\n");
  const audiencePreparedPreview = useMemo(() => {
    if (!preparedPreview || audienceMode !== "GROUPS" || !selectedCustomDisclaimerText) {
      return preparedPreview;
    }
    return {
      ...preparedPreview,
      message: replaceCallDisclaimer(preparedPreview.message, selectedCustomDisclaimerText),
    };
  }, [preparedPreview, audienceMode, selectedCustomDisclaimerText]);
  const selectedAudienceMembers = new Map(selectedAudienceGroups.flatMap(group => group.members).map(member => [`${member.type}:${member.id}`, member]));
  const selectedAudienceClientCount = [...selectedAudienceMembers.values()].filter(member => member.type === "CLIENT").length;
  const selectedAudienceBrokerCount = [...selectedAudienceMembers.values()].filter(member => member.type === "BROKER").length;
  const selectedAudienceTelegramCount = [...selectedAudienceMembers.values()].filter(member => member.type === "TELEGRAM").length;
  const selectedAudienceWhatsAppCount = [...selectedAudienceMembers.values()].filter(member => member.type === "WHATSAPP").length;

  const panelBg = form.action === "BUY" ? "#eef9ee" : "#fee2e2";
  const panelBorder = form.action === "BUY" ? "#7ac77a" : SELL_COLOR;
  

 const resetForm = () => {
  clearRecommendationDraft(localStorage, draftStorageKey);
  previewRequestRef.current += 1;
  previewLoadingRef.current = false;
  dispatch({ type: "RESET" });

  setIsErrataMode(false);
  setErrataSourceId(null);
  setDirectValue("");
  setSelectedLocalStockName("");

  // Reset uploaded media
  setSelectedFiles([]);
  setPreviewDialogOpen(false);
  setPreparedPreview(null);
  setPendingDraftPublish(null);
  setPreviewLoading(false);
  setAudienceMode("ALL_CONNECTED");
  setSelectedAudienceGroupIds([]);

};

const prepareResearchCallMessage = async (
  token: string,
  selectedNamedTemplate?: NamedResearchCallTemplate
): Promise<PreparedResearchCallMessage> => {
  if (!raDetails) {
    throw new Error("RA profile details are still loading. Please try again.");
  }

  const finalDisplayName = form.display_name.trim() || inputValue.trim();

  if (!finalDisplayName) {
    throw new Error("Stock name is required");
  }

  const finalSymbol =
    form.symbol && form.symbol !== "SYM"
      ? form.symbol.trim()
      : finalDisplayName.slice(0, 30);

  const formatExpiry = (date: string) => {
    const d = new Date(date);
    const day = d.getDate();
    const suffix =
      day % 10 === 1 && day !== 11
        ? "st"
        : day % 10 === 2 && day !== 12
          ? "nd"
          : day % 10 === 3 && day !== 13
            ? "rd"
            : "th";

    return `${day}${suffix} ${d.toLocaleString("en-IN", {
      month: "long",
      year: "numeric",
    })}`;
  };

  const publishedAt = new Date().toLocaleString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const raFullName = [
    raDetails?.salutation,
    raDetails?.first_name,
    raDetails?.middle_name,
    raDetails?.surname,
  ]
    .filter(Boolean)
    .join(" ");
  const raTemplateData = {
    fullName: raFullName || "N/A",
    salutation: raDetails?.salutation || "",
    firstName: raDetails?.first_name || "",
    middleName: raDetails?.middle_name || "",
    surname: raDetails?.surname || "",
    organizationName: raDetails?.org_name || "N/A",
    sebiRegistrationNumber: raDetails?.sebi_reg_no || "N/A",
    contactNumber: raDetails?.mobile || "N/A",
    email: raDetails?.email || "N/A",
    disclaimer: raDetails?.additional_comments || "",
    disclaimerLink: "",
    additionalComments: raDetails?.additional_comments || "",
  };
  const conservativeEntry = Number(form.rangeEnabled
    ? form.action === "BUY" ? form.entryUpper : form.entryLow
    : form.entry);
  const lotSize = Number(form.lotSize);
  const riskPercent = perLotRiskReward && conservativeEntry > 0 && lotSize > 0
    ? perLotRiskReward.risk / (conservativeEntry * lotSize) * 100 : undefined;
  const rewardPercent = perLotRiskReward && conservativeEntry > 0 && lotSize > 0
    ? perLotRiskReward.reward / (conservativeEntry * lotSize) * 100 : undefined;
  let savedMessageTemplates = {
    NEW_CALL: null,
    ERRATA: null,
  } as Awaited<ReturnType<typeof fetchResearchCallTemplates>>;

  try {
    savedMessageTemplates = await fetchResearchCallTemplates(token);
  } catch {
    console.warn(
      "RA message templates unavailable; using the existing message format."
    );
  }

  if (isErrataMode) {
    const trimmedRemark = form.remark.trim();
    const errataCallData = {
      publishedAt,
      instrument: finalDisplayName,
      symbol: finalSymbol,
      exchange: `${form.exchangeType} / ${form.exchange}`,
      exchangeType: form.exchangeType,
      marketType: form.exchange,
      action: form.action,
      callType: form.callType,
      timeHorizon: form.tradeType,
      expiry: form.expiry,
      entry: form.rangeEnabled ? `${form.entryLow} - ${form.entryUpper}` : form.entry,
      entryLow: form.rangeEnabled ? form.entryLow : "",
      entryUpper: form.rangeEnabled ? form.entryUpper : "",
      targets: [form.target, form.secondaryTargetEnabled ? form.target2 : null, form.secondaryTargetEnabled ? form.target3 : null],
      stopLosses: [form.stopLoss, form.stopLoss2Enabled ? form.stopLoss2 : null, form.stopLoss2Enabled ? form.stopLoss3 : null],
      holdingPeriod: form.holdingPeriod,
      rationale: form.rationale,
      underlyingStudy: form.underlyingStudy.map(study => study.label).join(", "),
      remarks: form.remark,
      lotSize: form.lotSize,
      riskPerLot: perLotRiskReward?.risk,
      rewardPerLot: perLotRiskReward?.reward,
      riskPercent,
      rewardPercent,
      riskRewardRatio: riskRewardRatio ?? undefined,
      status: "Errata",
      errataReason: trimmedRemark,
    };
    const defaultErrataMessage = formatDefaultRaErrata(errataCallData, raTemplateData);
    const errataTemplate = selectedNamedTemplate?.messageType === "ERRATA"
      ? selectedNamedTemplate.template
      : savedMessageTemplates.ERRATA;

    if (errataTemplate?.standardLayout) {
      return {
        message: formatDefaultRaErrata(errataCallData, raTemplateData),
        templateVersion: errataTemplate.version,
        templateSnapshot: JSON.stringify(errataTemplate),
      };
    }

    if (errataTemplate) {
      try {
        return {
          message: appendRiskReward(formatResearchCallMessage(
            errataTemplate,
            {
              publishedAt,
              instrument: finalDisplayName,
              symbol: finalSymbol,
              exchange: `${form.exchange} ${form.callType}`,
              exchangeType: form.exchangeType,
              marketType: form.exchange,
              action: form.action,
              callType: errataTemplate.canvasText ? form.callType : form.tradeType,
              entryLow: form.rangeEnabled ? form.entryLow : "",
              entryUpper: form.rangeEnabled ? form.entryUpper : "",
              entry: form.rangeEnabled
                ? `${form.entryLow} - ${form.entryUpper}`
                : form.entry,
              targets: [
                form.target,
                form.secondaryTargetEnabled ? form.target2 : null,
                form.secondaryTargetEnabled ? form.target3 : null,
              ],
              stopLosses: [
                form.stopLoss,
                form.stopLoss2Enabled ? form.stopLoss2 : null,
                form.stopLoss2Enabled ? form.stopLoss3 : null,
              ],
              expiry: form.expiry ? formatExpiry(form.expiry) : "N/A",
              timeHorizon: form.tradeType,
              holdingPeriod: form.holdingPeriod,
              rationale: form.rationale,
              underlyingStudy: form.underlyingStudy.map(study => study.label).join(", "),
              remarks: form.remark,
              lotSize: form.lotSize,
              riskPerLot: perLotRiskReward?.risk,
              rewardPerLot: perLotRiskReward?.reward,
              riskPercent,
              rewardPercent,
              riskRewardRatio: riskRewardRatio ?? undefined,
              status: "Errata",
              errataReason: trimmedRemark,
            },
            raTemplateData,
            "ERRATA"
          ), errataTemplate.canvasText ? null : riskRewardRatio),
          templateVersion: errataTemplate.version,
          templateSnapshot: selectedNamedTemplate?.messageType === "ERRATA" ? JSON.stringify({ ...errataTemplate, namedTemplateId: selectedNamedTemplate.id, name: selectedNamedTemplate.name }) : errataTemplate,
        };
      } catch {
        // Preserve the existing fallback when a saved template cannot be formatted.
      }
    }

    return {
      message: defaultErrataMessage,
      templateVersion: null,
      templateSnapshot: null,
    };
  }

  const now = new Date();
  const standardPublishedAt = `${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).format(now)}, ${new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(now)}`;
  const standardCallData = {
    publishedAt: standardPublishedAt,
    instrument: finalDisplayName,
    symbol: finalSymbol,
    exchange: `${form.exchangeType} / ${form.exchange}`,
    exchangeType: form.exchangeType,
    marketType: form.exchange,
    action: form.action,
    callType: form.callType,
    timeHorizon: form.tradeType,
    expiry: form.expiry,
    entry: form.rangeEnabled ? `${form.entryLow} - ${form.entryUpper}` : form.entry,
    entryLow: form.rangeEnabled ? form.entryLow : "",
    entryUpper: form.rangeEnabled ? form.entryUpper : "",
    targets: [form.target, form.secondaryTargetEnabled ? form.target2 : null, form.secondaryTargetEnabled ? form.target3 : null],
    stopLosses: [form.stopLoss, form.stopLoss2Enabled ? form.stopLoss2 : null, form.stopLoss2Enabled ? form.stopLoss3 : null],
    holdingPeriod: form.holdingPeriod,
    rationale: form.rationale,
    underlyingStudy: form.underlyingStudy.map(study => study.label).join(", "),
    remarks: form.remark,
    lotSize: form.lotSize,
    riskPerLot: perLotRiskReward?.risk,
    rewardPerLot: perLotRiskReward?.reward,
    riskPercent,
    rewardPercent,
    riskRewardRatio: riskRewardRatio ?? undefined,
    status: "Open",
  };
  const defaultPublishMessage = formatDefaultRaRecommendation(standardCallData, raTemplateData);
  const newCallTemplate = selectedNamedTemplate?.messageType === "NEW_CALL"
    ? selectedNamedTemplate.template
    : savedMessageTemplates.NEW_CALL;

  if (newCallTemplate?.standardLayout) {
    return {
      message: formatDefaultRaRecommendation(standardCallData, raTemplateData),
      templateVersion: newCallTemplate.version,
      templateSnapshot: JSON.stringify(newCallTemplate),
    };
  }

  if (newCallTemplate) {
    try {
      return {
        message: appendRiskReward(formatResearchCallMessage(
          newCallTemplate,
          {
            publishedAt,
            instrument: finalDisplayName,
            symbol: finalSymbol,
            exchange: `${form.exchangeType} / ${form.exchange}`,
            exchangeType: form.exchangeType,
            marketType: form.exchange,
            action: form.action,
            callType: form.callType,
            entryLow: form.rangeEnabled ? form.entryLow : "",
            entryUpper: form.rangeEnabled ? form.entryUpper : "",
            entry: form.rangeEnabled
              ? `${form.entryLow} - ${form.entryUpper}`
              : form.entry,
            targets: [
              form.target,
              form.secondaryTargetEnabled ? form.target2 : null,
              form.secondaryTargetEnabled ? form.target3 : null,
            ],
            stopLosses: [
              form.stopLoss,
              form.stopLoss2Enabled ? form.stopLoss2 : null,
              form.stopLoss2Enabled ? form.stopLoss3 : null,
            ],
            expiry: form.expiry ? formatExpiry(form.expiry) : "N/A",
            timeHorizon: form.tradeType,
            holdingPeriod: form.holdingPeriod,
            rationale: form.rationale,
            lotSize: form.lotSize,
            riskPerLot: perLotRiskReward?.risk,
            rewardPerLot: perLotRiskReward?.reward,
            riskPercent,
            rewardPercent,
            riskRewardRatio: riskRewardRatio ?? undefined,
            status: "Open",
            underlyingStudy:
              form.underlyingStudy.map((study) => study.label).join(", ") ||
              "N/A",
            remarks: form.remark || "N/A",
          },
          raTemplateData,
          "NEW_CALL"
        ), newCallTemplate.canvasText ? null : riskRewardRatio),
        templateVersion: newCallTemplate.version,
        templateSnapshot: JSON.stringify(selectedNamedTemplate?.messageType === "NEW_CALL" ? { ...newCallTemplate, namedTemplateId: selectedNamedTemplate.id, name: selectedNamedTemplate.name } : newCallTemplate),
      };
    } catch {
      // Preserve the existing fallback when a saved template cannot be formatted.
    }
  }

  return {
    message: defaultPublishMessage,
    templateVersion: null,
    templateSnapshot: null,
  };
};


const handleSubmit = async (
  preparedMessage?: PreparedResearchCallMessage
) => {
  if (submittingRef.current) return;

  submittingRef.current = true;
  setIsSubmitting(true);

  try {
    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please login again");
      return;
    }

    if (!raDetails) {
      alert("RA profile details are still loading. Please try again.");
      return;
    }
const finalDisplayName =
  form.display_name.trim() ||
  inputValue.trim();

    if (!finalDisplayName) {
      alert("Stock name is required");
      return;
    }

    const lotSizeValue = form.lotSize.trim() ? Number(form.lotSize) : null;
    if (lotSizeValue !== null && (!Number.isSafeInteger(lotSizeValue) || lotSizeValue < 1)) {
      alert("Lot Size must be a positive whole number");
      return;
    }

    const finalSymbol =
      form.symbol && form.symbol !== "SYM"
        ? form.symbol.trim()
        : finalDisplayName.slice(0, 30);
    const finalPreparedMessage =
      preparedMessage ?? await prepareResearchCallMessage(token);

    /*
     * =========================================================
     * ERRATA FLOW
     * =========================================================
     */
    if (isErrataMode) {
      if (!errataSourceId) {
        alert("Original research call ID is missing");
        return;
      }

      const trimmedRemark = form.remark.trim();

      if (!trimmedRemark) {
        alert("Research Analyst Remark is required for Errata");
        return;
      }

      const updates = {
        lot_size: lotSizeValue ?? undefined,
        entry_price: form.entry || undefined,

        entry_price_low: form.rangeEnabled
          ? form.entryLow || undefined
          : undefined,

        entry_price_upper: form.rangeEnabled
          ? form.entryUpper || undefined
          : undefined,

        target_price: form.target || undefined,

        target_price_2: form.secondaryTargetEnabled
          ? form.target2 || undefined
          : undefined,

        target_price_3: form.secondaryTargetEnabled
          ? form.target3 || undefined
          : undefined,

        stop_loss: form.stopLoss || undefined,

        stop_loss_2: form.stopLoss2Enabled
          ? form.stopLoss2 || undefined
          : undefined,

        stop_loss_3: form.stopLoss2Enabled
          ? form.stopLoss3 || undefined
          : undefined,

        holding_period: form.holdingPeriod || undefined,
        rationale: form.rationale || undefined,

        underlying_study:
          form.underlyingStudy
            .map((study) => study.label)
            .join(", ") || undefined,

        research_remarks: trimmedRemark,
      };

      const errataFormData = new FormData();
      selectedFiles.forEach(file => errataFormData.append("files", file));
      errataFormData.append("call_id", errataSourceId);
      errataFormData.append("updates", JSON.stringify(updates));
      errataFormData.append(
        "underlying_study_values",
        JSON.stringify(form.underlyingStudy.map((study) => study.value))
      );
      errataFormData.append("errata_reason", trimmedRemark);
      errataFormData.append("message_text", finalPreparedMessage.message);
      if (finalPreparedMessage.templateVersion !== null) {
        errataFormData.append("message_template_version", String(finalPreparedMessage.templateVersion));
      }
      if (finalPreparedMessage.templateSnapshot !== null) {
        errataFormData.append("message_template_snapshot", JSON.stringify(finalPreparedMessage.templateSnapshot));
      }
      errataFormData.append("audience_mode", audienceMode);
      errataFormData.append(
        "audience_group_ids",
        JSON.stringify(audienceMode === "GROUPS" ? selectedAudienceGroupIds : [])
      );

      const errataResponse = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/research/calls/errata`,
        errataFormData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        }
      );

      console.log("ERRATA API RESPONSE:", errataResponse.data);

      try {
        const telegramStatus = await axios.get(
          `${import.meta.env.VITE_API_URL}/api/telegram/status`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!telegramStatus.data?.connected) {
          alert("Errata created, but Telegram is not connected");

          await fetchRecommendations();
          resetForm();
          return;
        }

        await axios.post(
          `${import.meta.env.VITE_API_URL}/api/telegram/send-ra-message`,
          {
            message: finalPreparedMessage.message,
            researchCallId: errataResponse.data?.data?.id,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          }
        );

        alert("Errata Created ✅");
      } catch (telegramError: any) {
        console.error(
          "ERRATA TELEGRAM ERROR:",
          telegramError?.response?.data || telegramError
        );

        alert("Errata created, but Telegram sending failed");
      }

      await fetchRecommendations();
      resetForm();

      return;
    }

    /*
     * =========================================================
     * NORMAL PUBLISH FLOW
     * =========================================================
     */

    const payload = {
      status: "PUBLISHED",
      message_text: finalPreparedMessage.message,
      message_template_version: finalPreparedMessage.templateVersion,
      message_template_snapshot: finalPreparedMessage.templateSnapshot,

      exchange_type: form.exchangeType,
      market_type: form.exchange,

      symbol:
        finalSymbol,

      display_name: finalDisplayName,
      action: form.action,
      call_type: form.callType,
      trade_type: form.tradeType,
      expiry_date: form.expiry || null,
      lot_size: lotSizeValue,

      entry_price: form.entry || null,

      entry_price_low: form.rangeEnabled
        ? form.entryLow || null
        : null,

      entry_price_upper: form.rangeEnabled
        ? form.entryUpper || null
        : null,

      target_price: form.target || null,

      target_price_2: form.secondaryTargetEnabled
        ? form.target2 || null
        : null,

      target_price_3: form.secondaryTargetEnabled
        ? form.target3 || null
        : null,

      stop_loss: form.stopLoss || null,

      stop_loss_2: form.stopLoss2Enabled
        ? form.stopLoss2 || null
        : null,

      stop_loss_3: form.stopLoss2Enabled
        ? form.stopLoss3 || null
        : null,

      holding_period: form.holdingPeriod || null,
      rationale: form.rationale || null,

      underlying_study:
        form.underlyingStudy
          .map((study) => study.label)
          .join(", ") || null,

      underlying_study_values:
        JSON.stringify(
          form.underlyingStudy.map(
            (study) => study.value
          )
        ),

      is_algo: form.isAlgo,
      has_vested_interest: form.hasVestedInterest,
      research_remarks: form.remark.trim() || null,
      audience_mode: audienceMode,
      audience_group_ids: JSON.stringify(audienceMode === "GROUPS" ? selectedAudienceGroupIds : []),
    };

    const formData = new FormData();

    selectedFiles.forEach(file => formData.append("files", file));

    Object.entries(payload).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        formData.append(key, String(value));
      }
    });

    const createResponse = await axios.post(
      `${import.meta.env.VITE_API_URL}/api/research/calls`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      }
    );

    try {
      const telegramStatus = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/telegram/status`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!telegramStatus.data?.connected) {
        alert("Research call created, but Telegram is not connected");

        await fetchRecommendations();
        resetForm();
        return;
      }

      await axios.post(
        `${import.meta.env.VITE_API_URL}/api/telegram/send-ra-message`,
        {
          message: finalPreparedMessage.message,
          researchCallId: createResponse.data?.id,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );
    } catch (telegramError: any) {
      console.error(
        "PUBLISH TELEGRAM ERROR:",
        telegramError?.response?.data || telegramError
      );

      alert("Research call created, but Telegram sending failed");

      await fetchRecommendations();
      resetForm();
      return;
    }

    await fetchRecommendations();
    resetForm();

    alert("Research Call Created ✅");
  } catch (err: any) {
    console.error(
      "SUBMIT ERROR:",
      err?.response?.data || err
    );

    alert(
      err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Error submitting call"
    );
  } finally {
    submittingRef.current = false;
    setIsSubmitting(false);
  }
};






  // hooks 
  const generatedExpiryDates = useExpiryDates(
    form.callType as any,
    form.exchangeType as any
  );

  const autocomplete = useStockAutocomplete(form.exchangeType as "NSE" | "BSE");
  const [selectedLocalStockName, setSelectedLocalStockName] = useState("");

  const {
    inputValue,
    suggestion,
    setDirectValue,
    matches,
    handleInputChange,
    handleKeyDown,
    isLoading: stockSearchLoading,
  } = isErrataMode
      ? {
        inputValue: autocomplete.inputValue,
        suggestion: "",
        setDirectValue: autocomplete.setDirectValue,
        matches: [],
        handleInputChange: () => { },
        handleKeyDown: () => { },
        isLoading: false,
      }
      : autocomplete;

  const [debouncedInstrumentName, setDebouncedInstrumentName] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedInstrumentName(form.display_name.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [form.display_name]);

  const contractSymbol = form.symbol && form.symbol !== "SYM"
    ? form.symbol.trim()
    : /^[A-Za-z0-9&._-]{1,50}$/.test(inputValue.trim()) ? inputValue.trim() : "";
  const contractIdentifier = contractSymbol || selectedLocalStockName || (form.symbol === "SYM" ? debouncedInstrumentName : "");
  const expiryLookupKey = !isErrataMode && form.callType !== "Cash" && contractSymbol
    ? `${form.exchangeType}|${contractSymbol}|${form.callType}` : "";
  const [listedExpiryDates, setListedExpiryDates] = useState<{ key: string; dates: string[] }>({ key: "", dates: [] });
  const initiatedExpiryRef = useRef<{ day: string; symbol: string; callType: string; exchange: string } | null>(null);
  useEffect(() => {
    if (!expiryLookupKey) return;
    const controller = new AbortController();
    const token = localStorage.getItem("token");
    void axios.get(`${import.meta.env.VITE_API_URL}/api/research/instruments/expiries`, {
      params: { exchange: form.exchangeType, symbol: contractSymbol, callType: form.callType },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    }).then(response => {
      if (!controller.signal.aborted) {
        setListedExpiryDates({ key: expiryLookupKey, dates: Array.isArray(response.data?.expiries) ? response.data.expiries : [] });
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [expiryLookupKey, form.exchangeType, form.callType, contractSymbol]);
  const expiryDates = useMemo(() =>
    listedExpiryDates.key === expiryLookupKey && listedExpiryDates.dates.length > 0
      ? listedExpiryDates.dates.map(date => new Date(`${date}T12:00:00`))
      : generatedExpiryDates,
    [listedExpiryDates, expiryLookupKey, generatedExpiryDates]
  );
  const selectedExpiry = form.expiry ? new Date(form.expiry) : null;
  const contractExpiry = selectedExpiry && !Number.isNaN(selectedExpiry.getTime())
    ? `${selectedExpiry.getFullYear()}-${String(selectedExpiry.getMonth() + 1).padStart(2, "0")}-${String(selectedExpiry.getDate()).padStart(2, "0")}`
    : "";
  const lotLookupKey = !isErrataMode && contractIdentifier && (form.callType === "Cash" || contractExpiry)
    ? `${form.exchangeType}|${contractIdentifier}|${form.callType}|${contractExpiry}`
    : null;
  const lastLotLookupKey = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (lastLotLookupKey.current !== undefined && lastLotLookupKey.current !== lotLookupKey) {
      dispatch({ type: "SET_FIELD", field: "lotSize", value: "" });
    }
    lastLotLookupKey.current = lotLookupKey;
    if (!lotLookupKey) return;

    const controller = new AbortController();
    const token = localStorage.getItem("token");
    void axios.get(`${import.meta.env.VITE_API_URL}/api/research/instruments/lot-size`, {
      params: { exchange: form.exchangeType, symbol: contractSymbol, name: selectedLocalStockName, callType: form.callType, expiry: contractExpiry },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    }).then(response => {
      if (controller.signal.aborted) return;
      const lotSize = response.data?.lotSize;
      if (Number.isSafeInteger(lotSize) && lotSize > 0) {
        dispatch({ type: "SET_FIELD", field: "lotSize", value: String(lotSize) });
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [lotLookupKey, form.exchangeType, form.callType, contractExpiry, contractSymbol, selectedLocalStockName]);

  useEffect(() => {
    if (!restoredDraft || dashboardInitiateCall?.id) return;

    setDirectValue(restoredDraft.stockInput);
  }, [restoredDraft, dashboardInitiateCall?.id, setDirectValue]);

  useEffect(() => {
    saveRecommendationDraft(localStorage, draftStorageKey, {
      form,
      stockInput: inputValue,
      isErrataMode,
      errataSourceId,
      audienceMode,
      selectedAudienceGroupIds,
    });
  }, [
    audienceMode,
    draftStorageKey,
    errataSourceId,
    form,
    inputValue,
    isErrataMode,
    selectedAudienceGroupIds,
  ]);

  // =============================
  // Underlying Study helpers
  // =============================
  type StudyAutocompleteOption = StudyOption & { group: string };

  // Load recent selections from localStorage (if any)
useEffect(() => {
  let cancelled = false;

  const loadPreferences = async () => {
    const token =
      localStorage.getItem("token");

    try {
      if (!token) {
        throw new Error("No token");
      }

      const preferences =
        await fetchUnderlyingStudyPreferences(
          token
        );

      if (cancelled) {
        return;
      }

      setRecentStudyOptions(
        getStudiesByValues(
          preferences.recent.map(
            (item) => item.value
          )
        )
      );

      setFrequentStudyOptions(
        getStudiesByValues(
          preferences.frequent.map(
            (item) => item.value
          )
        )
      );
    } catch {
      // Browser fallback.
      try {
        const stored =
          localStorage.getItem(
            "recentUnderlyingStudies"
          );

        const values = stored
          ? JSON.parse(stored)
          : [];

        if (
          !cancelled &&
          Array.isArray(values)
        ) {
          setRecentStudyOptions(
            getStudiesByValues(
              values.slice(0, 5)
            )
          );
        }
      } catch {
        // Ignore malformed local storage.
      }
    }
  };

  void loadPreferences();

  return () => {
    cancelled = true;
  };
}, []);

  // Build options with 4 logical groups, including "Recently Selected"
const studyOptions:
  StudyAutocompleteOption[] =
  useMemo(() => {
    const savedOptions = form.underlyingStudy
      .filter((study) => study.value.startsWith("saved:"))
      .map((study) => ({ ...study, group: "Saved studies" }));
    return [...savedOptions, ...buildPersonalizedStudyOptions({
      frequentValues:
        frequentStudyOptions.map(
          (study) => study.value
        ),
      recentValues:
        recentStudyOptions.map(
          (study) => study.value
        ),
    })];
  }, [
    form.underlyingStudy,
    frequentStudyOptions,
    recentStudyOptions,
  ]);

const handleUnderlyingStudyChange = (
  _: unknown,
  newValue: StudyOption[]
) => {
  dispatch({
    type: "SET_FIELD",
    field: "underlyingStudy",
    value: newValue,
  });

  if (!newValue.length) {
    return;
  }

  setRecentStudyOptions((previous) => {
    const selectedValues =
      newValue.map(
        (study) => study.value
      );

    const previousValues =
      previous.map(
        (study) => study.value
      );

    const mergedValues = [
      ...selectedValues,
      ...previousValues.filter(
        (value) =>
          !selectedValues.includes(value)
      ),
    ].slice(0, 5);

    localStorage.setItem(
      "recentUnderlyingStudies",
      JSON.stringify(mergedValues)
    );

    return getStudiesByValues(
      mergedValues
    );
  });
};

  useEffect(() => {
    if (!expiryDates.length) {
      if (form.expiry) dispatch({ type: "SET_FIELD", field: "expiry", value: "" });
      return;
    }

    const currentExpiry = expiryDateKey(form.expiry);
    const matchingExpiry = expiryDates.find((date) => expiryDateKey(date) === currentExpiry);
    if (matchingExpiry) {
      if (form.expiry !== matchingExpiry.toISOString()) {
        dispatch({ type: "SET_FIELD", field: "expiry", value: matchingExpiry.toISOString() });
      }
      return;
    }
    if (initiatedExpiryRef.current?.day === currentExpiry &&
        initiatedExpiryRef.current.symbol === form.symbol &&
        initiatedExpiryRef.current.callType === form.callType &&
        initiatedExpiryRef.current.exchange === form.exchangeType) return;

    const first = expiryDates[0].toISOString();

    if (form.expiry !== first) {
      dispatch({ type: "SET_FIELD", field: "expiry", value: first });
    }
  }, [expiryDates, form.expiry, form.symbol, form.callType, form.exchangeType]);

  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const DATA_SOURCE =
    import.meta.env.VITE_API_URL + "/api/research/calls/my";

  const fetchRecommendations = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const response = await fetch(DATA_SOURCE, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("Unauthorized or failed request");
      }

      const data = await response.json();

      setRecommendations(Array.isArray(data) ? data : [data]);

    } catch (error) {
      console.error("Failed to fetch recommendations:", error);
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
  if (form.tradeType === "Intraday") {
    dispatch({ type: "SET_FIELD", field: "holdingPeriod", value: "0" });
  }
}, [form.tradeType]);

  useEffect(() => {
    fetchRecommendations();
    fetchRAMessageProfile();
    const token = localStorage.getItem("token");
    if (token) fetchNamedResearchCallTemplates(token).then(setGroupMessageTemplates).catch(() => setGroupMessageTemplates([]));

  }, []);

  useEffect(() => {
    let active = true;
    setAudienceLoading(true);
    Promise.all([fetchAudienceGroups(), fetchAudienceConnections()])
      .then(([groups, connections]) => {
        if (!active) return;
        setAudienceGroups(groups);
        setAllAudienceCounts({
          clients: connections.clients.length,
          brokers: connections.brokers.length,
          telegram: connections.telegram.length,
          whatsapp: connections.whatsapp.length,
        });
      })
      .catch(() => {
        if (active) setAudienceError("Audience groups could not be loaded. You can still publish to all connected recipients.");
      })
      .finally(() => { if (active) setAudienceLoading(false); });
    return () => { active = false; };
  }, []);


  const formatIndianDateTime = (
    value: string | Date
  ) => {
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }
  
    return date.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };
  
  const formatExpiryDate = (
    value?: string | null
  ) => {
    if (!value) return "N/A";
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }
  
    return date.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  // 1. EXIT FUNCTION (Removes the item from the list)

const handleExit = useCallback(
  async (
    item: any,
    exitPrice: number,
    exitRemark: string,
    options?: {
      previewOnly?: boolean;
      preparedMessage?: string;
      onPreview?: (message: string) => void;
    }
  ) => {
     const token = localStorage.getItem("token");

  if (!token) {
    throw new Error("Please login again");
  }

  if (!raDetails) {
    throw new Error("RA message profile is still loading");
  }

  if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
    throw new Error("Please enter a valid exit price");
  }

  const trimmedExitRemark = exitRemark.trim();

  if (!trimmedExitRemark) {
    throw new Error("Exit remark is required");
  }

  const entryPrice = Number(
    item.entry?.ideal ??
      item.entry_price ??
      item.entry?.low ??
      item.entry_price_low
  );

  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    throw new Error("Original entry price is not available");
  }

  const action = String(item.action || "").toUpperCase();

  if (action !== "BUY" && action !== "SELL") {
    throw new Error("Invalid recommendation action");
  }

  const pnl =
    action === "SELL"
      ? entryPrice - exitPrice
      : exitPrice - entryPrice;


  const formattedPnl =
    pnl > 0
      ? `Profit ${pnl.toFixed(2)}`
      : pnl < 0
        ? `Loss ${Math.abs(pnl).toFixed(2)}`
        : "No Profit / No Loss";

  const stockName =
    item.display_name ||
    item.name ||
    item.symbol ||
    "N/A";

  const marketType =
    item.instrument ||
    item.market_type ||
    "STOCK";

  const callType = item.call_type || "Cash";

  const disclaimer =
    item.disclaimer_snapshot ||
    raDetails.additional_comments ||
    "Investment in securities market are subject to market risks. Read all related documents carefully before investing.";

  const raFullName =
    raDetails.full_name ||
    [
      raDetails.salutation,
      raDetails.first_name,
      raDetails.middle_name,
      raDetails.surname,
    ]
      .filter(Boolean)
      .join(" ") ||
    "N/A";

  const organizationName =
    raDetails.org_name || "Tarkashh";



const exitHeader 
  = "EXIT Recommendation";

  const generatedExitMessage = `
  ${exitHeader}
Exit Message Published On : ${formatIndianDateTime(new Date())}

EXIT ${marketType} ${callType} Expiry: ${formatExpiryDate(
  item.expiry_date
)}

  Stock Name: ${stockName}
  Symbol: ${item.symbol || "N/A"}

  Call Type : Exit

Exit Price : ${exitPrice}

Entry Price : ${entryPrice}

PnL : ${formattedPnl}

Recommendation Published On : ${formatIndianDateTime(
    item.created_at
  )}

Remarks: ${trimmedExitRemark}

DISCLAIMER CUM DISCLOSURE:

${disclaimer}

Research Analyst: ${raFullName} (${organizationName})
SEBI Registration No: ${raDetails.sebi_reg_no || "N/A"}
Contact No: ${raDetails.mobile || "N/A"}
Email ID: ${raDetails.email || "N/A"}

Read Full Disclaimer / Disclosure at:
https://lotusfunds.com/disclaimer&disclosure
`.trim();

  if (options?.previewOnly) {
    options.onPreview?.(generatedExitMessage);
    return;
  }

  const exitMessage =
    options?.preparedMessage?.trim() || generatedExitMessage;

  const response = await axios.patch(
    `${import.meta.env.VITE_API_URL}/api/research/calls/${item.id}/exit`,
    {
      exit_price: exitPrice,
      exit_remark: trimmedExitRemark,
      message_text: exitMessage,
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );

  setRecommendations((previous) =>
    previous.map((recommendation) =>
      recommendation.id === item.id
        ? {
            ...recommendation,
            status: "CLOSED",
            exit_price: exitPrice,
            exit_remark: trimmedExitRemark,
            closed_at:
              response.data?.data?.closed_at ||
              response.data?.closed_at ||
              new Date().toISOString(),
          }
        : recommendation
    )
  );

  try {
    const telegramStatus = await axios.get(
      `${import.meta.env.VITE_API_URL}/api/telegram/status`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!telegramStatus.data?.connected) {
      alert(
        "Research call exited and WhatsApp queued, but Telegram is not connected"
      );
      return;
    }

    await axios.post(
      `${import.meta.env.VITE_API_URL}/api/telegram/send-ra-message`,
      {
        message: exitMessage,
        researchCallId: item.id,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    alert(
      "Research call exited. WhatsApp queued and Telegram sending started ✅"
    );
  } catch (telegramError: any) {
    console.error(
      "EXIT TELEGRAM ERROR:",
      telegramError?.response?.data || telegramError
    );

    alert(
      telegramError?.response?.data?.message ||
        "Research call exited and WhatsApp queued, but Telegram sending failed"
    );
  }
  },
  [raDetails]
);


const handleViewHistory = useCallback(async (item: any) => {
  try {
    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please login again");
      return;
    }

    setHistoryDialogOpen(true);
    setHistoryLoading(true);
    setVersionHistory([]);

    const res = await axios.get(
      `${import.meta.env.VITE_API_URL}/api/research/calls/${item.id}/versions`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setVersionHistory(res.data?.versions || []);
  } catch (err: any) {
    console.error(
      "VERSION HISTORY ERROR:",
      err?.response?.data || err
    );

    alert(
      err?.response?.data?.message ||
        "Failed to load version history"
    );

    setHistoryDialogOpen(false);
  } finally {
    setHistoryLoading(false);
  }
}, []);


      const handleActionChange = useCallback(
  (_: React.MouseEvent<HTMLElement>, value: "BUY" | "SELL" | null) => {
    if (!value) return;

    const nextTradeType =
      value === "BUY" && form.tradeType === "STBT"
        ? "BTST"
        : value === "SELL" && form.tradeType === "BTST"
          ? "STBT"
          : form.tradeType;

    dispatch({
      type: "SET_FORM",
      payload: {
        action: value,
        tradeType: nextTradeType,
      },
    });
  },
  [form.tradeType]
);


  // 2. MODIFY FUNCTION (Loads data back into the form)
  const handleModify = useCallback((item) => {
    startTransition(() => {
      const formUpdate: Partial<RecommendationForm> = {
        rangeEnabled: Boolean(item.entry?.low || item.entry?.high),
        secondaryTargetEnabled: Boolean(item.targets?.[1] || item.targets?.[2]),
        stopLoss2Enabled: Boolean(item.stop_losses?.[1] || item.stop_losses?.[2]),
        exchangeType: item.exchange,
        exchange: item.instrument,
        action: item.action,
        callType: item.call_type,
        tradeType: item.trade_type,
        symbol: item.symbol || "SYM",
        display_name: item.name || item.display_name || "",
        lotSize: "",
        expiry: item.expiry_date || "",
        entry: item.entry?.ideal?.toString() || "",
        target: item.targets?.[0]?.toString() || "",
        stopLoss: item.stop_losses?.[0]?.toString() || "",
        holdingPeriod: item.holding_period?.toString() || "",
        entryLow: item.entry?.low?.toString() || "",
        entryUpper: item.entry?.high?.toString() || "",
        target2: item.targets?.[1]?.toString() || "",
        target3: item.targets?.[2]?.toString() || "",
        stopLoss2: item.stop_losses?.[1]?.toString() || "",
        stopLoss3: item.stop_losses?.[2]?.toString() || "",
        rationale: item.rationale || "",
 remark: "",
        isAlgo: Boolean(item.flags?.algo),
        hasVestedInterest: Boolean(item.flags?.vested_interest),
       underlyingStudy: item.underlying_study
  ? getStudiesByLabels(item.underlying_study.split(","))
  : [],
      };

      dispatch({ type: "SET_FORM", payload: formUpdate });
      setIsErrataMode(true);
      setErrataSourceId(item.id);
      setAudienceMode(item.audience_mode === "GROUPS" ? "GROUPS" : "ALL_CONNECTED");
      setSelectedAudienceGroupIds(
        item.audience_mode === "GROUPS" && Array.isArray(item.audience_groups_snapshot)
          ? item.audience_groups_snapshot.map((group: { id?: unknown }) => String(group.id || "")).filter(Boolean)
          : []
      );
      setAudienceError("");
      setDirectValue(item.name || item.symbol || "");
      setSelectedLocalStockName("");
    });

    window.scrollTo({ top: 0 });
  }, [setDirectValue]);
  // Temporary
  const [wasValidated, setWasValidated] = useState(false);


const validatePublishForm = () => {
  setWasValidated(true);
  const missingFields = getMissingFields();

  if (missingFields.length > 0) {
    alert(`Please fill required fields:\n\n${missingFields.join(", ")}`);
    return false;
  }

  if (underlyingStudyTooLong) {
    alert(
      `Underlying Study must not exceed ${MAX_UNDERLYING_STUDY_LENGTH} characters. Remove one or more selections.`
    );
    return false;
  }

  if (tooManyUnderlyingStudies) {
    alert(`Select no more than ${MAX_UNDERLYING_STUDIES} underlying studies.`);
    return false;
  }

  const priceErr =
    getPriceError("entry", form) ||
    getPriceError("target", form) ||
    getPriceError("stopLoss", form) ||
    getPriceError("entryLow", form) ||
    getPriceError("entryUpper", form) ||
    getPriceError("target2", form) ||
    getPriceError("target3", form) ||
    getPriceError("stopLoss2", form) ||
    getPriceError("stopLoss3", form);

  if (priceErr) {
    const priceRow = document.getElementById("prices-row");
    if (priceRow) {
      priceRow.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return false;
  }

  if (isErrataMode && !errataSourceId) {
    alert("Original research call ID is missing");
    return false;
  }

  if (isErrataMode && !form.remark.trim()) {
    alert("Research Analyst Remark is required for Errata");
    return false;
  }

  return true;
};

const prepareAndOpenPreview = async () => {
  if (previewLoadingRef.current || isSubmitting) return;

  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login again");
    return;
  }

  const requestId = previewRequestRef.current + 1;
  previewRequestRef.current = requestId;
  previewLoadingRef.current = true;
  setPreviewLoading(true);
  setPreparedPreview(null);

  try {
    const selectedTemplate = audienceMode === "GROUPS"
      ? resolveNamedTemplateForGroups(selectedAudienceGroupIds).template
      : undefined;
    const preparedMessage = await prepareResearchCallMessage(token, selectedTemplate);
    if (previewRequestRef.current !== requestId) return;

    setPreparedPreview(preparedMessage);
    setPreviewDialogOpen(true);
    setWasValidated(false);
  } catch (error) {
    if (previewRequestRef.current !== requestId) return;
    alert(
      error instanceof Error
        ? error.message
        : "Unable to prepare message preview"
    );
  } finally {
    if (previewRequestRef.current === requestId) {
      previewLoadingRef.current = false;
      setPreviewLoading(false);
    }
  }
};

const refreshPreviewForAudience = async (mode: "ALL_CONNECTED" | "GROUPS", groupIds: string[]) => {
  setAudienceMode(mode);
  setSelectedAudienceGroupIds(groupIds);
  setAudienceError("");
  if (!previewDialogOpen) return;
  const token = localStorage.getItem("token");
  if (!token) return;
  setPreviewLoading(true);
  try {
    const selectedTemplate = mode === "GROUPS" ? resolveNamedTemplateForGroups(groupIds).template : undefined;
    const nextPreview = await prepareResearchCallMessage(token, selectedTemplate);
    setPreparedPreview(nextPreview);
  } catch (error) {
    setAudienceError(error instanceof Error ? error.message : "Unable to prepare this audience preview.");
  } finally { setPreviewLoading(false); }
};

const validateAndPublish = async (
  event: MouseEvent<HTMLButtonElement>
) => {
  event.preventDefault();
  if (isSubmitting || previewLoading || !validatePublishForm()) return;

  await prepareAndOpenPreview();
};

const validateAndPreview = async (
  event: MouseEvent<HTMLButtonElement>
) => {
  event.preventDefault();
  if (isSubmitting || previewLoading || !validatePublishForm()) return;

  await prepareAndOpenPreview();
};

const handleClosePreview = () => {
  if (isSubmitting) return;
  setPreviewDialogOpen(false);
  setPreparedPreview(null);
};

const publishTrackedDraft = async (
  item: any,
  preparedMessage: PreparedResearchCallMessage
) => {
  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login again");
    return;
  }

  if (audienceMode === "GROUPS" && selectedAudienceGroupIds.length === 0) {
    setAudienceError("Select at least one group before publishing.");
    return;
  }

  setIsSubmitting(true);
  try {
    const publishFormData = new FormData();
    publishFormData.append("message_text", preparedMessage.message);
    publishFormData.append("audience_mode", audienceMode);
    publishFormData.append("audience_group_ids", JSON.stringify(audienceMode === "GROUPS" ? selectedAudienceGroupIds : []));
    selectedFiles.forEach(file => publishFormData.append("files", file));

    await axios.patch(
      `${import.meta.env.VITE_API_URL}/api/research/calls/${item.id}/publish`,
      publishFormData,
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" } }
    );

    setRecommendations((previous) =>
      previous.map((recommendation) =>
        recommendation.id === item.id
          ? { ...recommendation, status: "PUBLISHED" }
          : recommendation
      )
    );

    try {
      const telegramStatus = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/telegram/status`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (telegramStatus.data?.connected) {
        await axios.post(
          `${import.meta.env.VITE_API_URL}/api/telegram/send-ra-message`,
          { message: preparedMessage.message, researchCallId: item.id },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        alert("Call published successfully ✅");
      } else {
        alert("Call published, but Telegram is not connected");
      }
    } catch (telegramError: any) {
      console.error("DRAFT TELEGRAM ERROR:", telegramError?.response?.data || telegramError);
      alert("Call published, but Telegram sending failed");
    }

    setPreviewDialogOpen(false);
    setPreparedPreview(null);
    await fetchRecommendations();
    resetForm();
  } catch (error: any) {
    console.error("Draft publish failed:", error?.response?.data || error);
    alert(error?.response?.data?.message || "Unable to publish the call");
  } finally {
    setIsSubmitting(false);
  }
};

const handleConfirmPreview = async () => {
  if (!preparedPreview || isSubmitting) return;
  if (audienceMode === "GROUPS" && selectedAudienceGroupIds.length === 0) {
    setAudienceError("Select at least one group before publishing.");
    return;
  }
  const messageToPublish = audiencePreparedPreview ?? preparedPreview;
  if (pendingDraftPublish) {
    await publishTrackedDraft(pendingDraftPublish, messageToPublish);
    return;
  }
  await handleSubmit(messageToPublish);
};


  /// populate 
  useEffect(() => {
    (window as any).populateForm = () => {
      dispatch({
        type: "SET_FORM",
        payload: {
          exchangeType: "NSE",
          exchange: "STOCK",
          action: "BUY",
          callType: "Cash",
          tradeType: "Short Term",
          symbol: "SYM",
          entry: "250",
          entryLow: "240",
          entryUpper: "260",
          target: "270",
          target2: "285",
          target3: "300",
          stopLoss: "230",
          stopLoss2: "220",
          stopLoss3: "210",
          expiry: "2026-03-28",
          holdingPeriod: "30 Days",
          rationale: "Break Out Play",
        underlyingStudy: [
  {
    label: "RSI + Volume Confirmation",
    value: "rsi_volume",
  },
],
          rangeEnabled: true,
          secondaryTargetEnabled: true,
          stopLoss2Enabled: true,
          remark: "Strong breakout with volume confirmation.",
        }
      });
      setDirectValue("A.F. Enterprises Ltd");
      console.log("Form Populated ✅");
    };
  },
  [setDirectValue]
);




  //instiate
// const handleInitiate = useCallback(async (item: any) => {
//   try {
//     const token = localStorage.getItem("token");

//     if (!token) {
//       alert("Please login again");
//       return;
//     }

//     const telegramStatus = await axios.get(
//       `${import.meta.env.VITE_API_URL}/api/telegram/status`,
//       {
//         headers: {
//           Authorization: `Bearer ${token}`,
//         },
//       }
//     );

//     if (!telegramStatus.data.connected) {
//       alert("Please connect Telegram first");
//       return;
//     }



//       const getEntry = () => {
//       if (!item.entry) return "-";

//       if (item.entry.low && item.entry.high) {
//         return `${item.entry.low} - ${item.entry.high}`;
//       }

//       return item.entry.ideal || "-";
//     };

//      const formatExpiry = (date: string) => {
//   const d = new Date(date);

//   const day = d.getDate();
//   const suffix =
//     day % 10 === 1 && day !== 11
//       ? "st"
//       : day % 10 === 2 && day !== 12
//       ? "nd"
//       : day % 10 === 3 && day !== 13
//       ? "rd"
//       : "th";

//   return `${day}${suffix} ${d.toLocaleString("en-IN", {
//     month: "long",
//     year: "numeric",
//   })}`;
// };



// const raFullName = [
//   raDetails?.salutation,
//   raDetails?.first_name,
//   raDetails?.middle_name,
//   raDetails?.surname,
// ]
//   .filter(Boolean)
//   .join(" ");

// const disclaimer =
//   raDetails?.additional_comments ||
//   "Investment in securities market are subject to market risks. Read all related documents carefully before investing.";


//    const publishMessage = `
// Published On : ${new Date().toLocaleString("en-IN", {
//   day: "numeric",
//   month: "long",
//   year: "numeric",
//   hour: "numeric",
//   minute: "2-digit",
//   second: "2-digit",
//   hour12: true,
// })}

// ${item.action || "N/A"} ${item.exchange || "N/A"} ${item.call_type || "N/A"} Expiry: ${
//   item.expiry_date ? formatExpiry(item.expiry_date) : "N/A"
// }

// Stock Name: ${item.name || item.symbol || "N/A"}

// Call Type  : ${item.trade_type || "N/A"}

// Entry  : ${getEntry()}

// Target  : ${item.targets?.[0] || "-"}${
//   item.targets?.[1] || item.targets?.[2]
//     ? `
// T2  : ${item.targets?.[1] || "-"}
// T3  : ${item.targets?.[2] || "-"}`
//     : ""
// }

// SL  : ${item.stop_losses?.[0] || "-"}${
//   item.stop_losses?.[1] || item.stop_losses?.[2]
//     ? `
// SL 2  : ${item.stop_losses?.[1] || "-"}
// SL 3  : ${item.stop_losses?.[2] || "-"}`
//     : ""
// }

// Holding Period: ${item.holding_period || "N/A"}

// Rationale: ${item.rationale || "N/A"}
// Underlying Study: ${item.underlying_study || "N/A"}
// Remarks: ${item.remarks || "N/A"}

// DISCLAIMER CUM DISCLOSURE:

// ${disclaimer}

// Research Analyst: ${raFullName || "N/A"} (${raDetails?.org_name || "N/A"})
// SEBI Registration No: ${raDetails?.sebi_reg_no || "N/A"}
// Contact No: ${raDetails?.mobile || "N/A"}
// Email ID: ${raDetails?.email || "N/A"}

// Read Full Disclaimer / Disclosure at:
// https://lotusfunds.com/disclaimer&disclosure
// `.trim();



//    await axios.patch(
//   `${import.meta.env.VITE_API_URL}/api/research/calls/${item.id}/publish`,
//   {
//     message_text: publishMessage,
//   },
//   {
//     headers: {
//       Authorization: `Bearer ${token}`,
//     },
//   }
// );

//     setRecommendations((prev) =>
//       prev.map((rec) =>
//         rec.id === item.id
//           ? { ...rec, status: "PUBLISHED" }
//           : rec
//       )
//     );

  

//     console.log("TELEGRAM MESSAGE:", publishMessage);

    

//     await axios.post(
//       `${import.meta.env.VITE_API_URL}/api/telegram/send-ra-message`,
//       {
//         message: publishMessage,
//       },
//       {
//         headers: {
//           Authorization: `Bearer ${token}`,
//         },
//       }
//     );

//     alert("Call initiated successfully ✅");
//   } catch (err: any) {
//     console.error(err);

//     alert(
//       err?.response?.data?.message ||
//       "Something went wrong"
//     );
//   }
// }, [raDetails]);



// const handleTrack = async () => {
//       if (submittingRef.current) return;

//   submittingRef.current = true;
//   setIsSubmitting(true);
//   try {
//     const token = localStorage.getItem("token");

//     if (!token) {
//       alert("Please login again");
//       return;
//     }
//     const missingFields = getMissingFields();

// if (missingFields.length > 0) {
//   alert(`Please fill required fields:\n\n${missingFields.join(", ")}`);
//   return;
// }

//     const finalDisplayName = (
//       typeof suggestion === "string"
//         ? suggestion
//         : (suggestion as any)?.display_name ?? inputValue
//     ).trim();


//         const priceErr =
//   getPriceError("entry", form) ||
//   getPriceError("target", form) ||
//   getPriceError("stopLoss", form) ||
//   getPriceError("entryLow", form) ||
//   getPriceError("entryUpper", form) ||
//   getPriceError("target2", form) ||
//   getPriceError("target3", form) ||
//   getPriceError("stopLoss2", form) ||
//   getPriceError("stopLoss3", form);

// if (priceErr) {
//   const priceRow = document.getElementById("prices-row");

//   if (priceRow) {
//     priceRow.scrollIntoView({
//       behavior: "smooth",
//       block: "center",
//     });
//   }

//   return;
// }

//     // 🔹 Base payload
//     const payload = {
//       status: "DRAFT",

//       exchange_type: form.exchangeType,
//       market_type: form.exchange,
//       symbol: form.symbol || finalDisplayName,
//       display_name: finalDisplayName,

//       action: form.action,
//       call_type: form.callType,
//       trade_type: form.tradeType,
//       expiry_date: form.expiry || null,

//       // 🔹 Entry
//       entry_price: form.entry || null,
//       entry_price_low: form.rangeEnabled ? form.entryLow || null : null,
//       entry_price_upper: form.rangeEnabled ? form.entryUpper || null : null,

//       // 🔹 Targets
//       target_price: form.target || null,
//       target_price_2: form.secondaryTargetEnabled
//         ? form.target2 || null
//         : null,
//       target_price_3: form.secondaryTargetEnabled
//         ? form.target3 || null
//         : null,

//       // 🔹 Stop Loss
//       stop_loss: form.stopLoss || null,
//       stop_loss_2: form.stopLoss2Enabled
//         ? form.stopLoss2 || null
//         : null,
//       stop_loss_3: form.stopLoss2Enabled
//         ? form.stopLoss3 || null
//         : null,

//       // ⚠️ FIXED KEY
//       holding_period: form.holdingPeriod || null,

//       rationale: form.rationale,
//       underlying_study: form.underlyingStudy.map((s) => s.label).join(", ") || null,

//       is_algo: false,
//       has_vested_interest: false,
//       research_remarks: form.remark || null,
//     };

//     // =========================================================
//     // ✅ CONVERT TO FORMDATA
//     // =========================================================
//     const formData = new FormData();

//     // 🔹 attach file if exists
//     if (selectedFile) {
//       formData.append("file", selectedFile);
//     }

//     // 🔹 append all fields
//     Object.entries(payload).forEach(([key, value]) => {
//       if (value !== null && value !== undefined) {
//         formData.append(key, value as any);
//       }
//     });

//     console.log("TRACK FORM DATA READY");

//     // =========================================================
//     // ✅ API CALL
//     // =========================================================
//     await axios.post(
//       `${import.meta.env.VITE_API_URL}/api/research/calls`,
//       formData,
//       {
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "multipart/form-data",
//         },
//       }
//     );
//     await fetchRecommendations();

//     // Optional reset
//      resetForm();

//     alert("Draft Saved ✅");

//     // 🔥 Refresh list
    

//  } catch (err: any) {
//   console.error("Track failed:", err?.response?.data || err);

//   alert(
//     err?.response?.data?.message ||
//       err?.response?.data?.error ||
//       "Track failed"
//   );
// }finally {
//     submittingRef.current = false;
//     setIsSubmitting(false);
//   }
  
// };

const handleInitiate = useCallback(async (item: any) => {
  const savedExpiryDay = typeof item.expiry_date === "string" ? item.expiry_date.slice(0, 10) : "";
  const savedExpiry = /^\d{4}-\d{2}-\d{2}$/.test(savedExpiryDay)
    ? new Date(`${savedExpiryDay}T12:00:00`).toISOString()
    : "";
  initiatedExpiryRef.current = savedExpiry
    ? { day: savedExpiryDay, symbol: item.symbol || "SYM", callType: item.call_type || "Cash", exchange: item.exchange || "NSE" }
    : null;
  const formUpdate: Partial<RecommendationForm> = {
    exchangeType: item.exchange || "NSE",
    exchange: item.instrument || "STOCK",
    action: item.action || "BUY",
    callType: item.call_type || "Cash",
    tradeType: item.trade_type || "Short Term",
    symbol: item.symbol || "SYM",
    display_name: item.name || item.display_name || item.symbol || "",
    lotSize: "",
    expiry: savedExpiry,
    entry: item.entry?.ideal?.toString() || "",
    entryLow: item.entry?.low?.toString() || "",
    entryUpper: item.entry?.high?.toString() || "",
    target: item.targets?.[0]?.toString() || "",
    target2: item.targets?.[1]?.toString() || "",
    target3: item.targets?.[2]?.toString() || "",
    stopLoss: item.stop_losses?.[0]?.toString() || "",
    stopLoss2: item.stop_losses?.[1]?.toString() || "",
    stopLoss3: item.stop_losses?.[2]?.toString() || "",
    holdingPeriod: item.holding_period?.toString() || "",
    rationale: item.rationale || "",
    remark: item.remarks || "",
    isAlgo: Boolean(item.flags?.algo),
    hasVestedInterest: Boolean(item.flags?.vested_interest),
    underlyingStudy: savedStudySelections(item.underlying_study),
    rangeEnabled: Boolean(item.entry?.low || item.entry?.high),
    secondaryTargetEnabled: Boolean(item.targets?.[1] || item.targets?.[2]),
    stopLoss2Enabled: Boolean(item.stop_losses?.[1] || item.stop_losses?.[2]),
  };

  dispatch({ type: "SET_FORM", payload: formUpdate });
  setDirectValue(item.name || item.display_name || item.symbol || "");
  setSelectedLocalStockName("");
  setIsErrataMode(false);
  setErrataSourceId(null);
  setPendingDraftPublish(item);
  setAudienceMode(item.audience_mode === "GROUPS" ? "GROUPS" : "ALL_CONNECTED");
  setSelectedAudienceGroupIds(
    item.audience_mode === "GROUPS" && Array.isArray(item.audience_groups_snapshot)
      ? item.audience_groups_snapshot.map((group: { id?: unknown }) => String(group.id || "")).filter(Boolean)
      : []
  );
  setSelectedFiles([]);
  setPreparedPreview(null);
  setPreviewDialogOpen(false);
  setAudienceError("");
  setWasValidated(false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}, [setDirectValue]);

useEffect(() => {
  if (!dashboardInitiateCall?.id || initiatedDashboardCallId.current === dashboardInitiateCall.id) return;
  initiatedDashboardCallId.current = dashboardInitiateCall.id;
  void handleInitiate(dashboardInitiateCall);
}, [dashboardInitiateCall, handleInitiate]);

const handleTrack = async () => {
  if (submittingRef.current) return;

  submittingRef.current = true;
  setIsSubmitting(true);

  try {
    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please login again");
      return;
    }

    const missingFields = getMissingFields().filter(
      (field) => field !== "Underlying Study"
    );

    if (missingFields.length > 0) {
      alert(
        `Please fill required fields:\n\n${missingFields.join(", ")}`
      );
      return;
    }

    if (underlyingStudyTooLong || tooManyUnderlyingStudies) {
      alert(
        tooManyUnderlyingStudies
          ? `Select no more than ${MAX_UNDERLYING_STUDIES} underlying studies.`
          : `Underlying Study must not exceed ${MAX_UNDERLYING_STUDY_LENGTH} characters.`
      );
      return;
    }

    /*
     * suggestion and inputValue are strings from useStockAutocomplete.
     * Use the completed suggestion when it matches the typed text.
     * Otherwise use exactly what the user typed.
     */
    

    const priceErr =
      getPriceError("entry", form) ||
      getPriceError("target", form) ||
      getPriceError("stopLoss", form) ||
      getPriceError("entryLow", form) ||
      getPriceError("entryUpper", form) ||
      getPriceError("target2", form) ||
      getPriceError("target3", form) ||
      getPriceError("stopLoss2", form) ||
      getPriceError("stopLoss3", form);

    if (priceErr) {
      const priceRow = document.getElementById("prices-row");

      if (priceRow) {
        priceRow.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }

      return;
    }

    const underlyingStudy = Array.isArray(form.underlyingStudy)
      ? form.underlyingStudy
          .map((study) => study.label)
          .filter(Boolean)
          .join(", ")
      : "";

    /*
     * Do not use form.symbol here because its initial value is "SYM".
     * Until the autocomplete hook returns a separate symbol field,
     * use the selected/displayed stock name for both fields.
     */

    const finalDisplayName =
  form.display_name.trim() ||
  inputValue.trim();

if (!finalDisplayName) {
  alert("Stock name is required");
  return;
}

const finalSymbol = String(
  form.symbol && form.symbol !== "SYM"
    ? form.symbol
    : finalDisplayName
)
  .trim()
  .slice(0, 30);

    const payload = {
      status: "DRAFT",

      exchange_type: form.exchangeType,
      market_type: form.exchange,

     symbol: finalSymbol.slice(0, 30),
  display_name: finalDisplayName,

      action: form.action,
      call_type: form.callType,
      trade_type: form.tradeType,
      expiry_date: form.expiry || null,

      entry_price: form.entry || null,

      entry_price_low: form.rangeEnabled
        ? form.entryLow || null
        : null,

      entry_price_upper: form.rangeEnabled
        ? form.entryUpper || null
        : null,

      target_price: form.target || null,

      target_price_2: form.secondaryTargetEnabled
        ? form.target2 || null
        : null,

      target_price_3: form.secondaryTargetEnabled
        ? form.target3 || null
        : null,

      stop_loss: form.stopLoss || null,

      stop_loss_2: form.stopLoss2Enabled
        ? form.stopLoss2 || null
        : null,

      stop_loss_3: form.stopLoss2Enabled
        ? form.stopLoss3 || null
        : null,

      holding_period: form.holdingPeriod || null,
      rationale: form.rationale || null,
      underlying_study: underlyingStudy || null,
      underlying_study_values:
        JSON.stringify(
          form.underlyingStudy.map(
            (study) => study.value
          )
        ),

      is_algo: form.isAlgo,
      has_vested_interest: form.hasVestedInterest,

      research_remarks: form.remark || null,
      audience_mode: audienceMode,
      audience_group_ids: JSON.stringify(audienceMode === "GROUPS" ? selectedAudienceGroupIds : []),
    };

    console.log("TRACK PAYLOAD:", payload);

    const formData = new FormData();

    selectedFiles.forEach(file => formData.append("files", file));

    Object.entries(payload).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        formData.append(key, String(value));
      }
    });

    await axios.post(
      `${import.meta.env.VITE_API_URL}/api/research/calls`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      }
    );

    await fetchRecommendations();

    resetForm();

    alert("Draft Saved ✅");
  } catch (err: any) {
    console.error(
      "Track failed:",
      err?.response?.data || err
    );

    alert(
      err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Track failed"
    );
  } finally {
    submittingRef.current = false;
    setIsSubmitting(false);
  }
};




 

const validateAndTrack = (event: MouseEvent<HTMLButtonElement>) => {
  event.preventDefault();
  setWasValidated(true);

 const priceErr =
  getPriceError("entry", form) ||
  getPriceError("target", form) ||
  getPriceError("stopLoss", form) ||
  getPriceError("entryLow", form) ||
  getPriceError("entryUpper", form) ||
  getPriceError("target2", form) ||
  getPriceError("target3", form) ||
  getPriceError("stopLoss2", form) ||
  getPriceError("stopLoss3", form);

  if (priceErr) {
    const priceRow = document.getElementById("prices-row");
    if (priceRow) {
      priceRow.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }

  handleTrack();
};

  // Add this helper function outside or inside your component
const getPriceError = (field: string, currentForm: any): string | null => {
  const action = currentForm.action;

  const entry = parseFloat(currentForm.entry) || 0;
  const target = parseFloat(currentForm.target) || 0;
  const stopLoss = parseFloat(currentForm.stopLoss) || 0;

  const entryLow = parseFloat(currentForm.entryLow) || 0;
  const entryUpper = parseFloat(currentForm.entryUpper) || 0;

  const target2 = parseFloat(currentForm.target2) || 0;
  const target3 = parseFloat(currentForm.target3) || 0;

  const stopLoss2 = parseFloat(currentForm.stopLoss2) || 0;
  const stopLoss3 = parseFloat(currentForm.stopLoss3) || 0;

  // RANGE: Lower Entry < Upper Entry
  if (
    currentForm.rangeEnabled &&
    (field === "entryLow" || field === "entryUpper") &&
    entryLow &&
    entryUpper &&
    entryLow >= entryUpper
  ) {
    return "Lower Entry must be less than Upper Entry";
  }

  // BUY LOGIC
  if (action === "BUY") {
    // Entry < Target
    if (field === "target" && entry && target && target <= entry) {
      return "Target must be greater than Entry";
    }

    // Entry > Stop Loss
    if (field === "stopLoss" && entry && stopLoss && stopLoss >= entry) {
      return "Stop Loss must be less than Entry";
    }

    // Entry < Target < T2 < T3
    if (
      currentForm.secondaryTargetEnabled &&
      (field === "target" || field === "target2" || field === "target3") &&
      entry &&
      target &&
      target2 &&
      target3 &&
      !(entry < target && target < target2 && target2 < target3)
    ) {
      return "For BUY: Entry < Target < T2 < T3";
    }

    // Entry > SL > SL2 > SL3
    if (
      currentForm.stopLoss2Enabled &&
      (field === "stopLoss" || field === "stopLoss2" || field === "stopLoss3") &&
      entry &&
      stopLoss &&
      stopLoss2 &&
      stopLoss3 &&
      !(entry > stopLoss && stopLoss > stopLoss2 && stopLoss2 > stopLoss3)
    ) {
      return "For BUY: Entry > SL > SL2 > SL3";
    }
  }

  // SELL LOGIC
  if (action === "SELL") {
    // Entry > Target
    if (field === "target" && entry && target && target >= entry) {
      return "Target must be less than Entry";
    }

    // Entry < Stop Loss
    if (field === "stopLoss" && entry && stopLoss && stopLoss <= entry) {
      return "Stop Loss must be greater than Entry";
    }

    // Entry > Target > T2 > T3
    if (
      currentForm.secondaryTargetEnabled &&
      (field === "target" || field === "target2" || field === "target3") &&
      entry &&
      target &&
      target2 &&
      target3 &&
      !(entry > target && target > target2 && target2 > target3)
    ) {
      return "For SELL: Entry > Target > T2 > T3";
    }

    // Entry < SL < SL2 < SL3
    if (
      currentForm.stopLoss2Enabled &&
      (field === "stopLoss" || field === "stopLoss2" || field === "stopLoss3") &&
      entry &&
      stopLoss &&
      stopLoss2 &&
      stopLoss3 &&
      !(entry < stopLoss && stopLoss < stopLoss2 && stopLoss2 < stopLoss3)
    ) {
      return "For SELL: Entry < SL < SL2 < SL3";
    }
  }

  return null;
};




const getMainPriceError = useCallback(
  (
    field: MainPriceField,
    values: {
      entry: string;
      target: string;
      stopLoss: string;
    }
  ) => {
    return getPriceError(field, {
      ...form,
      ...values,
    });
  },
  [
    form.action,
    form.rangeEnabled,
    form.entryLow,
    form.entryUpper,
    form.secondaryTargetEnabled,
    form.target2,
    form.target3,
    form.stopLoss2Enabled,
    form.stopLoss2,
    form.stopLoss3,
  ]
);

const changeMainPrice = useCallback(
  (field: MainPriceField, value: string) => {
    dispatch({
      type: "SET_FIELD",
      field,
      value,
    });
  },
  []
);

const commitRemark = useCallback((value: string) => {
  dispatch({
    type: "SET_FIELD",
    field: "remark",
    value,
  });
}, []);

const changeAdditionalPrice = useCallback(
  (
    field: AdditionalPriceField,
    value: string
  ) => {
    dispatch({
      type: "SET_FIELD",
      field,
      value,
    });
  },
  []
);
const toggleAdditionalSection = useCallback(
  (field: AdditionalToggleField) => {
    dispatch({
      type: "TOGGLE_ADDITIONAL",
      field,
    });
  },
  []
);

const getAdditionalPriceError = useCallback(
  (
    field: AdditionalPriceField,
    values: Record<
      AdditionalPriceField,
      string
    >
  ) => {
    return getPriceError(field, {
      ...form,
      ...values,
    });
  },
  [
    form.action,
    form.entry,
    form.target,
    form.stopLoss,
    form.rangeEnabled,
    form.secondaryTargetEnabled,
    form.stopLoss2Enabled,
  ]
);


const selectedStudyValues = useMemo(
  () =>
    form.underlyingStudy.map((selected) => ({
      ...selected,
      group:
        UNDERLYING_STUDIES.find((group) =>
          group.options.some(
            (option) => option.value === selected.value
          )
        )?.group ?? "Fundamental & General Analysis",
    })),
  [form.underlyingStudy]
);

const updateField = useCallback(
  <K extends keyof RecommendationForm>(
    field: K,
    value: RecommendationForm[K]
  ) => {
    dispatch({
      type: "SET_FIELD",
      field,
      value,
    });
  },
  []
);

const mainPriceValues = useMemo(
  () => ({
    entry: form.entry,
    target: form.target,
    stopLoss: form.stopLoss,
  }),
  [
    form.entry,
    form.target,
    form.stopLoss,
  ]
);

const additionalPriceValues = useMemo(
  () => ({
    entryLow: form.entryLow,
    entryUpper: form.entryUpper,
    target2: form.target2,
    target3: form.target3,
    stopLoss2: form.stopLoss2,
    stopLoss3: form.stopLoss3,
  }),
  [
    form.entryLow,
    form.entryUpper,
    form.target2,
    form.target3,
    form.stopLoss2,
    form.stopLoss3,
  ]
);




const additionalPriceToggles = useMemo(
  () => ({
    rangeEnabled: form.rangeEnabled,
    secondaryTargetEnabled: form.secondaryTargetEnabled,
    stopLoss2Enabled: form.stopLoss2Enabled,
  }),
  [
    form.rangeEnabled,
    form.secondaryTargetEnabled,
    form.stopLoss2Enabled,
  ]
);

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", lg: "3fr 1.5fr" },
        gap: { xs: 2, md: 1.5 },
        alignItems: "start",
        height: "auto",
        p: { xs: 1, sm: 1.5 },
        boxSizing: "border-box",
 
    // FIX FOR MOBILE
    width: "100%",
    overflowX: "hidden",       
    "& > *": {
      minWidth: 0, // allows both panels to shrink properly on phone
    },
        
      }}
    >
      {/* LEFT PANEL */}
      <Paper
        component="form"
        noValidate
        sx={{
          p: { xs: 1.25, sm: 1.5 },
          backgroundColor: panelBg,
          border: `1px solid ${panelBorder}`,
          borderRadius: 2,
          display: "flex",
          flexDirection: "column",
          height: "auto",
          minHeight: "auto",
          width: "100%",
          maxWidth: "100%",
          alignSelf: "start",
          gap: 1,
          "& .MuiTextField-root": {
            "& .MuiOutlinedInput-root": {
              ...(wasValidated && {
                "& input:invalid": {
                  "& ~ .MuiOutlinedInput-notchedOutline": {
                    borderColor: "red !important",
                    borderWidth: "2px",
                  }
                }
              })
            }
          }
        }}
      >
        {pendingDraftPublish && (
          <Alert severity="info">
            Draft loaded: {pendingDraftPublish.name || pendingDraftPublish.display_name || pendingDraftPublish.symbol}. Review the details below, then select Publish Call.
            <Typography variant="caption" display="block">
              Saved audience: {pendingDraftPublish.audience_mode === "GROUPS"
                ? (Array.isArray(pendingDraftPublish.audience_groups_snapshot)
                    ? pendingDraftPublish.audience_groups_snapshot.map((group: { name?: string }) => group.name).filter(Boolean).join(", ")
                    : "Selected groups") || "Selected groups"
                : "All connected recipients"}
              {` · ${resolveRecommendationMedia(pendingDraftPublish.file_url, pendingDraftPublish.attachments).length} saved file(s)`}
            </Typography>
          </Alert>
        )}
        {isErrataMode && (
          <Box
            sx={{
              backgroundColor: "#fff3cd",
              border: "1px solid #ffeeba",
              color: "#856404",
              px: 2,
              py: 1,
              borderRadius: 1,
              mb: 1,
              fontSize: "0.75rem",
              fontWeight: 600
            }}
          >
            You are creating an ERRATA for Call ID: {errataSourceId}
          </Box>
        )}
        <Box
  sx={{
    display: "flex",
    flexDirection: {
      xs: "column", // phone
      sm: "row",    // tablet & laptop
    },
    alignItems: {
      xs: "stretch",
      sm: "center",
    },
    justifyContent: "space-between",
    gap: {
      xs: 1,
      sm: 0,
    },
    mb: 1,
  }}
>

          <Typography variant="subtitle1" fontWeight={700} sx={{ fontSize: { xs: "0.9rem", sm: "1.1rem" } }}>
            New Recommendation
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={form.exchangeType}
           onChange={(_, value) => {
  if (value) {
    updateField("exchangeType", value);
  }
}}
           sx={{
  width: {
    xs: "100%", // phone
    sm: "auto", // tablet & laptop unchanged
  },
  backgroundColor: "#eef2f7",

  "& .MuiToggleButtonGroup-grouped": {
    border: "none",
    px: 1.5,
    py: 0.5,
    fontSize: "0.7rem",
    fontWeight: 700,

    flex: {
      xs: 1,      // phone: NSE and BSE take equal width
      sm: "unset" // laptop stays exactly as it is now
    },

    "&.Mui-selected": {
      backgroundColor: "#4f6bed",
      color: "#fff",
    },
  },
}}
          >
            <ToggleButton value="NSE">NSE</ToggleButton>
            <ToggleButton value="BSE">BSE</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {/* Action & Call Type Row */}
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 1 }}>
          <Box
  sx={{
    display: "flex",
    flexDirection: {
      xs: "column",
      sm: "row",
    },
    alignItems: {
      xs: "stretch",
      sm: "center",
    },
    justifyContent: "space-between",
    gap: 1,
  }}
>
<ToggleButtonGroup
  size="small"
  exclusive
  value={form.action}
  onChange={handleActionChange}
  sx={{
    width: {
      xs: "100%",
      sm: "auto",
    },

    "& .MuiToggleButtonGroup-grouped": {
      flex: {
        xs: 1,
        sm: "unset",
      },
    },
  }}
>
              <ToggleButton value="BUY" sx={{ fontWeight: 700, px: 2, fontSize: "0.7rem", ...getActionStyles(form.action, "BUY") }}>BUY</ToggleButton>
              <ToggleButton value="SELL" sx={{ fontWeight: 700, px: 2, fontSize: "0.7rem", ...getActionStyles(form.action, "SELL") }}>SELL</ToggleButton>
            </ToggleButtonGroup>

            <Box
  sx={{
    width: {
      xs: "100%",
      sm: "auto",
    },
    overflowX: {
      xs: "auto",
      sm: "visible",
    },
    "&::-webkit-scrollbar": {
      display: "none",
    },
    scrollbarWidth: "none",
  }}
>
              <ToggleButtonGroup
                size="small" exclusive value={form.callType} onChange={(_, value) => {
  if (value) {
    updateField("callType", value);
  }
}}
              sx={{
  backgroundColor: "#eef2f7",

  display: {
    xs: "inline-flex",
    sm: "flex",
  },

  width: {
    xs: "max-content",
    sm: "auto",
  },

  whiteSpace: "nowrap",

  "& .MuiToggleButtonGroup-grouped": {
    border: "none",

    flex: {
      xs: "0 0 auto",
      sm: 1,
    },

    minWidth: {
      xs: 95,
      sm: 0,
    },

    px: 1.5,
    py: 0.8,

    fontSize: "0.65rem",
    fontWeight: 700,

    "&.Mui-selected": {
      backgroundColor: "#4f6bed",
      color: "#fff",
    },
  },
}}
              >
                <ToggleButton value="Cash">CASH</ToggleButton>
                <ToggleButton value="Futures">FUTURES</ToggleButton>
                <ToggleButton value="Option Call">OPT CALL</ToggleButton>
                <ToggleButton value="Option Put">OPT PUT</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Box>
        </Box>

        {/* Stock & Trade Type Row */}
        <Box sx={{ display: "flex",
    flexDirection: { xs: "column", md: "row" }, // only mobile changes
    alignItems: { xs: "flex-start", md: "center" },
    justifyContent: "space-between",
    mb: 1,
    gap: 1,
    width: "100%", }}>
          {/* STOCK / INDEX GROUP */}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={form.exchange}
            onChange={(_, value) => {
  if (value) {
    updateField("exchange", value);
  }
}}
sx={{
  width: {
    xs: "100%",
    md: "auto",
  },

  backgroundColor: "#eef2f7",

  "& .MuiToggleButtonGroup-grouped": {
    border: "none",

    flex: {
      xs: 1,
      md: "unset",
    },

    px: 1.5,
    py: 0.8,

    fontSize: "0.65rem",
    fontWeight: 700,
    color: "#6b7280",

    "&.Mui-selected": {
      backgroundColor: "#4f6bed",
      color: "#fff",

      "&:hover": {
        backgroundColor: "#3b51c5",
      },
    },
  },
}}
          >
            <ToggleButton value="STOCK">STOCK</ToggleButton>
            <ToggleButton value="INDEX">INDEX</ToggleButton>
          </ToggleButtonGroup>

          {/* TRADE TYPE GROUP */}
          <Box sx={{
  width: {
    xs: "100%",
    md: "auto",
  },

  overflowX: {
    xs: "auto",
    md: "visible",
  },

  "&::-webkit-scrollbar": {
    display: "none",
  },

  scrollbarWidth: "none",
}}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={form.tradeType}
              onChange={(_, value) => {
                if (!value) return;
                if (value === "STBT") {
                  dispatch({ type: "SET_FORM", payload: { tradeType: value, action: "SELL" } });
                  return;
                }
                if (value === "BTST") {
                  dispatch({ type: "SET_FORM", payload: { tradeType: value, action: "BUY" } });
                  return;
                }
                updateField("tradeType", value);
              }}
              sx={{
  backgroundColor: "#eef2f7",

  display: {
    xs: "inline-flex",
    md: "flex",
  },

  width: {
    xs: "max-content",
    md: "100%",
  },

  borderRadius: 1.5,

  "& .MuiToggleButtonGroup-grouped": {
    border: "none",

    flex: {
      xs: "0 0 auto",
      md: 1,
    },

    minWidth: {
      xs: 95,
      md: 0,
    },

    px: 2,
    py: 0.8,

    fontSize: {
      xs: "0.68rem",
      md: "0.7rem",
    },

    fontWeight: 700,
    whiteSpace: "nowrap",
    color: "#6b7280",

    "&.Mui-selected": {
      backgroundColor: "#4f6bed",
      color: "#fff",

      "&:hover": {
        backgroundColor: "#3b51c5",
      },
    },
    "&.Mui-disabled": {
      color: "#9ca3af",
      backgroundColor: "#e5e7eb",
      opacity: 0.7,
      cursor: "not-allowed",
    },
  },
}}
            >
              <ToggleButton value="Intraday">Intraday</ToggleButton>
              <ToggleButton value="BTST" disabled={form.action === "SELL"}>BTST</ToggleButton>
              <ToggleButton value="STBT" disabled={form.action === "BUY"}>STBT</ToggleButton>
              <ToggleButton value="Short Term">Short Term</ToggleButton>
              <ToggleButton
                value="Long Term"
                disabled={["Futures", "Option Call", "Option Put"].includes(form.callType)}
              >
                Long Term
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        </Box>

        {/* Script Row */}
        <Box
  sx={{
    display: "grid",
    gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "minmax(0, 1fr) 180px 145px" },
    alignItems: "start",
    gap: { xs: 0.75, sm: 1 },
    mb: 0.5,
    width: "100%",
  }}
>
          <Box sx={{ position: 'relative', display: 'flex', gridColumn: { xs: "1 / -1", sm: "auto" }, minWidth: 0 }}>
            {suggestion && suggestion.toLowerCase().startsWith(inputValue.toLowerCase()) && (
              <Box
                sx={{
                  position: "absolute",
                  top: 9,
                  left: 14,
                  color: "rgba(0, 0, 0, 0.3)",
                  pointerEvents: "none",
                  fontSize: "1rem",
                  whiteSpace: "pre",
                  zIndex: 0,
                }}
              >
                <span style={{ color: "transparent" }}>{inputValue}</span>
                {suggestion.slice(inputValue.length)}
              </Box>
            )}

            <Autocomplete
              disabled={isErrataMode}
              freeSolo
              options={matches}
           getOptionLabel={(option) => {
  if (typeof option === "string") {
    return option;
  }

  const name = option.name.trim();
  const symbol = option.symbol.trim();

  if (
    !symbol ||
    symbol.toLowerCase() === name.toLowerCase()
  ) {
    return name;
  }

  return `${name} (${symbol})`;
}}
              loading={stockSearchLoading}
              inputValue={inputValue}
            onInputChange={(event, value, reason) => {
  if (reason === "input" || reason === "clear") {
    setSelectedLocalStockName("");
    handleInputChange(event, value);

    dispatch({
      type: "SET_FORM",
      payload: {
        symbol: "SYM",
        display_name: value,
      },
    });
  }
}}
              onKeyDown={handleKeyDown}
           onChange={(_, newValue) => {
  if (typeof newValue === "string") {
    const value = newValue.trim();

    setDirectValue(value);
    setSelectedLocalStockName("");

    dispatch({
      type: "SET_FORM",
      payload: {
        symbol: "SYM",
        display_name: value,
      },
    });

    return;
  }

  if (newValue) {
    const selectedName = newValue.name.trim();
    const selectedSymbol = newValue.symbol.trim();

    setDirectValue(selectedName);
    setSelectedLocalStockName(selectedSymbol ? "" : selectedName);

    dispatch({
      type: "SET_FORM",
      payload: {
        symbol:
          selectedSymbol.toLowerCase() ===
          selectedName.toLowerCase()
            ? "SYM"
            : selectedSymbol.slice(0, 30),

        display_name: selectedName,
      },
    });
  }
}}
              isOptionEqualToValue={(option, value) =>
                typeof option === "string" || typeof value === "string"
                  ? option === value
                  : option.exchange === value.exchange &&
                    option.symbol === value.symbol
              }
              sx={{
                flexGrow: 1,
                zIndex: 1,
                "& .MuiOutlinedInput-root": { backgroundColor: "transparent" },
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  required
                  size="small"
                  placeholder={inputValue ? "" : "Script Name/Symbol"}
                  variant="outlined"
                />
              )}
            />

          </Box>
          <Box sx={{ display: "flex", gap: 1, width: "100%", minWidth: 0 }}>
            <Select
              size="small"
              value={form.expiry}
              onChange={(e) => dispatch({ type: "SET_FIELD", field: "expiry", value: e.target.value })}
              disabled={form.callType === "Cash"}
              displayEmpty
              sx={{
                flexGrow: 1,
                minWidth: 0,
                height: 32,
                fontSize: "0.8rem",
              }}
            >
              {form.callType === "Cash" && (
                <MenuItem value="">
                  No Expiry
                </MenuItem>
              )}

              {form.expiry && !expiryDates.some((date) => expiryDateKey(date) === expiryDateKey(form.expiry)) && (
                <MenuItem value={form.expiry}>
                  {new Date(form.expiry).toDateString()} (saved)
                </MenuItem>
              )}

              {expiryDates.map((d) => (
                <MenuItem key={d.toISOString()} value={d.toISOString()}>
                  {d.toDateString()}
                </MenuItem>
              ))}
            </Select>
          </Box>
          <Box sx={{ width: "100%", minWidth: 0 }}>
          <TextField
            fullWidth
            size="small"
            type="number"
            label="Lot Size"
            value={form.lotSize}
            InputProps={{ readOnly: true }}
            inputProps={{ min: 1, step: 1 }}
            sx={{ "& .MuiInputBase-root": { backgroundColor: "#F8FAFC" } }}
          />
          </Box>
        </Box>

        {/* Prices Row */}
<PriceSection
  values={mainPriceValues}
  wasValidated={wasValidated}
  onChange={changeMainPrice}
  getError={getMainPriceError}
/>

        {/* Switched Options Row */}
  <AdditionalPriceSection
   values={additionalPriceValues}
  toggles={additionalPriceToggles}
  wasValidated={wasValidated}
  onToggle={toggleAdditionalSection}
  onChange={changeAdditionalPrice}
  getError={getAdditionalPriceError}
/>

        {/* Holding period & Rationale Container */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column", // Stack sections vertically
            gap: 1.5,
            mb: 1
          }}
        >
          {/* Holding Period and live Risk : Reward */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) minmax(300px, 0.72fr)" },
              gap: 1.5,
              alignItems: "stretch",
            }}
          >
          <Box sx={{ width: "100%",
    maxWidth: "100%",
    overflowX: { xs: "auto", md: "visible" },
    overflowY: "hidden",
    boxSizing: "border-box",
    pr: { xs: 1, md: 0 },

    "&::-webkit-scrollbar": {
      display: "none",
    },
    scrollbarWidth: "none", }}>
            <FormControl
              fullWidth
              error={wasValidated && !form.holdingPeriod && form.tradeType !== "Intraday"}
              sx={{ mt: 1 }}
            >
              <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, mb: 0.5 }}>Holding Period</Typography>

              {/* Intraday Logic */}
              {form.tradeType === "Intraday" && (
                <RadioGroup
  row
  value="0"
  onChange={(e) =>
    dispatch({ type: "SET_FIELD", field: "holdingPeriod", value: "0" })
  }
>
                  <FormControlLabel value={form.holdingPeriod} control={<Radio size="small" color="primary" />} label={<Typography sx={{ fontSize: '0.65rem' }}>0</Typography>} checked={form.holdingPeriod === "0"} />
                </RadioGroup>
              )}

              {/* BTST/STBT Logic */}
              {(form.tradeType === "BTST" || form.tradeType === "STBT") && (
                <RadioGroup row value={form.holdingPeriod} onChange={(e) => dispatch({ type: "SET_FIELD", field: "holdingPeriod", value: e.target.value })}>
                  <FormControlLabel value="0" control={<Radio size="small" color="primary" />} label={<Typography sx={{ fontSize: '0.65rem' }}>0</Typography>} />
                  <FormControlLabel value="1" control={<Radio size="small" color="primary" />} label={<Typography sx={{ fontSize: '0.65rem' }}>1</Typography>} />
                </RadioGroup>
              )}

              {/* Short Term Logic */}
              {form.tradeType === "Short Term" && (
                <RadioGroup row value={form.holdingPeriod} onChange={(e) => dispatch({ type: "SET_FIELD", field: "holdingPeriod", value: e.target.value })}>
                  <FormControlLabel value="7 Days" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 7 Days</Typography>} />
                  <FormControlLabel value="30 Days" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 30 Days</Typography>} />
                  <FormControlLabel value="90 Days" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 90 Days</Typography>} />
                </RadioGroup>
              )}

              {/* Long Term Logic */}
              {form.tradeType === "Long Term" && (
                <RadioGroup row value={form.holdingPeriod} onChange={(e) => dispatch({ type: "SET_FIELD", field: "holdingPeriod", value: e.target.value })}>
                  <FormControlLabel value="6 Months" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 6 Months</Typography>} />
                  <FormControlLabel value="1 Year" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 1 Year</Typography>} />
                  <FormControlLabel value="5 Years" control={<Radio size="small" />} label={<Typography sx={{ fontSize: '0.65rem' }}>Upto 5 Years</Typography>} />
                </RadioGroup>
              )}
              {/* This shows the red text below the radios if empty */}
              {wasValidated && !form.holdingPeriod && form.tradeType !== "Intraday" && (
                <FormHelperText sx={{ fontSize: '0.6rem', mt: 0 }}>Please select a holding period</FormHelperText>
              )}
            </FormControl>
          </Box>

          <RiskRewardSummary ratio={riskRewardRatio} ready={riskRewardReady} perLot={riskRewardReady ? perLotRiskReward : null} />
          </Box>

          {/* Rationale */}
          <Box sx={{ width: "100%", display: "flex", flexDirection: "column", gap: 0.5 }}>
            <Typography sx={{ fontSize: '0.7rem', fontWeight: 700 }}>Rationale</Typography>
            <Box sx={{ width: "100%" }}>
              <ToggleButtonGroup
                size="small"
                exclusive
                value={form.rationale}
                onChange={(_, value) => {
  if (value) {
    updateField("rationale", value);
  }
}}
sx={{
  backgroundColor: "#eef2f7",

  // Mobile only fix
  display: "flex",
  flexWrap: { xs: "wrap", md: "nowrap" },
  width: "100%",

  "& .MuiToggleButtonGroup-grouped": {
    border: "none",

    // 2 buttons per row on phone
    flex: { xs: "0 0 calc(50% - 4px)", md: "unset" },

    px: 1,
    fontSize: "0.65rem",
    fontWeight: 700,
    color: "#6b7280",

    "&.Mui-selected": {
      backgroundColor: "#4f6bed",
      color: "#fff",
      "&:hover": {
        backgroundColor: "#3b51c5",
      },
    },
  },
}}
>
                <ToggleButton value="Overbought Condition">OVERBOUGHT</ToggleButton>
                <ToggleButton value="Oversold Condition">OVERSOLD</ToggleButton>
                <ToggleButton value="Momentum Play">MOMENTUM</ToggleButton>
                <ToggleButton value="Break Out Play">BREAK OUT</ToggleButton>
                <ToggleButton value="Break Down Play">BREAK DOWN</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Box>
        </Box>

        {/* Underlying Study */}
        <Box sx={{ mb: 1 }}>
          <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, mb: 0.5 }}>
            Underlying Study{isErrataMode ? " (optional)" : ""}
          </Typography>
<Autocomplete<StudyAutocompleteOption, true, false, false>
  multiple
  disableCloseOnSelect
  size="small"
  fullWidth
  options={studyOptions}
 value={selectedStudyValues}
  inputValue={underlyingStudyInput}
  onInputChange={(_, newInput) => setUnderlyingStudyInput(newInput)}
  onChange={handleUnderlyingStudyChange}
  getOptionLabel={(option) => option.label}
  groupBy={(option) => option.group}
  isOptionEqualToValue={(option, value) => option.value === value.value}
  renderOption={(props, option, { selected }) => (
    <li {...props}>
      <Checkbox
        size="small"
        checked={selected}
        sx={{ mr: 1 }}
      />
      {option.label}
    </li>
  )}
  renderInput={(params) => (
    <TextField
      required={!isErrataMode}
      {...params}
      error={
        wasValidated &&
        ((!isErrataMode && !form.underlyingStudy.length) ||
          underlyingStudyTooLong ||
          tooManyUnderlyingStudies)
      }
      helperText={
        tooManyUnderlyingStudies
          ? `${form.underlyingStudy.length}/${MAX_UNDERLYING_STUDIES} selections - remove one or more selections`
          : underlyingStudyTooLong
          ? `${underlyingStudyText.length}/${MAX_UNDERLYING_STUDY_LENGTH} characters - remove one or more selections`
          : wasValidated && !isErrataMode && !form.underlyingStudy.length
            ? "Select at least one underlying study"
            : undefined
      }
      placeholder={
        form.underlyingStudy.length
          ? ""
          : isErrataMode
            ? "Leave blank to keep the existing study"
            : "Select one or more underlying studies"
      }
      variant="outlined"
    />
  )}
  renderGroup={(params) => (
    <Box key={params.key}>
      <Typography
        sx={{
          px: 1.5,
          pt: 1,
          pb: 0.25,
          fontSize: "0.65rem",
          fontWeight: 700,
          color: "#6b7280",
        }}
      >
        {params.group}
      </Typography>
      {params.children}
    </Box>
  )}
/>
        </Box>

        {/* Remarks & Upload */}
        <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, mb: 2 }}>
        <Box
  sx={{
    flex: 1,
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  }}
>
  <RemarksField
    value={form.remark}
    onCommit={commitRemark}
  />

  {isErrataMode && (
    <Typography
      sx={{
        fontSize: "0.65rem",
        color: "text.secondary",
        mt: 0.5,
      }}
    >
      This remark is required and will be saved as the Errata reason.
    </Typography>
  )}
</Box>

<Box
  sx={{
    display: "flex",
    flexDirection: "column",
    gap: 1,
    minWidth: { xs: "100%", sm: 180 },
  }}
>
            <RecommendationMediaUpload
              key={pendingDraftPublish?.id || (isErrataMode ? `errata-${errataSourceId}` : "new-call")}
              files={selectedFiles}
              onChange={setSelectedFiles}
              existingAttachments={pendingDraftPublish
                ? resolveRecommendationMedia(pendingDraftPublish.file_url, pendingDraftPublish.attachments)
                : []}
              disabled={isSubmitting || previewLoading}
            />
            {pendingDraftPublish && (
              <Typography variant="caption" color="text.secondary">
                {resolveRecommendationMedia(pendingDraftPublish.file_url, pendingDraftPublish.attachments).length > 0
                  ? "Watchlist files stay attached when published. You can also add more files here."
                  : "Add files here if you want them attached to the published call."}
              </Typography>
            )}
            {isErrataMode && (
              <Typography variant="caption" color="text.secondary">
                Earlier files remain in the original call history. Only files uploaded here go with this correction.
              </Typography>
            )}
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Typography sx={{ fontSize: '0.65rem', fontWeight: 600 }}>Is this an Algo Powered Recommendation?</Typography>
              <Switch size="small" checked={form.isAlgo} onChange={(event) => updateField("isAlgo", event.target.checked)} />
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Typography sx={{ fontSize: '0.65rem', fontWeight: 600 }}>Vested Interest?</Typography>
              <Switch size="small" checked={form.hasVestedInterest} onChange={(event) => updateField("hasVestedInterest", event.target.checked)} />
            </Box>
          </Box>
        </Box>

      <Box
  sx={{
    display: "flex",
    flexDirection: {
      xs: "column", // Phone
      sm: "row",    // Tablet & Laptop
    },
    gap: 1.5,
    mt: 2,
    width: "100%",
    justifyContent: "flex-start",
  }}
>
   <Button
  type="button"
  disabled={isSubmitting || previewLoading}
  variant="contained"
  onClick={validateAndPublish}
 sx={{
  fontWeight: 700,
  px: 4,
  width: {
    xs: "100%",
    sm: "auto",
  },
}}
>
  {previewLoading
    ? "Preparing Preview..."
    : isSubmitting
    ? isErrataMode
      ? "Creating Errata..."
      : "Publishing..."
    : isErrataMode
      ? "Create Errata"
      : "Publish Call"}
</Button>

<Button
  type="button"
  disabled={isSubmitting || previewLoading}
  variant="outlined"
  onClick={validateAndPreview}
  sx={{
    width: {
      xs: "100%",
      sm: "auto",
    },
  }}
>
  {previewLoading
    ? "Preparing Preview..."
    : isErrataMode
      ? "Preview Errata"
      : "Preview Message"}
</Button>

<Button
  type="button"
  disabled={isSubmitting || isErrataMode}
  variant="outlined"
  onClick={validateAndTrack}
  sx={{
    width: {
      xs: "100%",
      sm: "auto",
    },
  }}
>
  {isSubmitting ? "Adding to Watchlist..." : "Watchlist"}
</Button>


<Button
  type="button"
  variant="outlined"
  disabled={isSubmitting}
  onClick={resetForm}
  sx={{
    width: {
      xs: "100%",
      sm: "auto",
    },
  }}
>
  Reset
</Button>



        </Box>

      </Paper>

 <RecommendationsPanel
  loading={loading}
  recommendations={recommendations}
  raPhoneNumber={raDetails?.mobile}
  onModify={handleModify}
  onExit={handleExit}
  onInitiate={handleInitiate}
  onViewHistory={handleViewHistory}
/>
      {/* RIGHT PANEL */}

<Dialog
  open={previewDialogOpen}
  onClose={handleClosePreview}
  fullWidth
  maxWidth="sm"
>
  <DialogTitle>
    {isErrataMode
      ? "Errata Message Preview"
      : "Research Call Message Preview"}
  </DialogTitle>
  <DialogContent dividers>
    <PreviewChannelStatus raPhoneNumber={raDetails?.mobile} />
    <Paper variant="outlined" sx={{ p: 2, mb: 2, bgcolor: "#FBFCFF" }}>
      <Typography fontWeight={800}>Select audience</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{isErrataMode ? "Confirm who should receive this correction. The original call’s audience is preselected." : "Choose who can see and receive this research call. The final recipient list is saved with the call."}</Typography>
      {audienceError && <Alert severity="warning" onClose={() => setAudienceError("")} sx={{ mb: 1.5 }}>{audienceError}</Alert>}
      <RadioGroup value={audienceMode} onChange={event => void refreshPreviewForAudience(event.target.value as "ALL_CONNECTED" | "GROUPS", selectedAudienceGroupIds)}>
        <FormControlLabel value="ALL_CONNECTED" control={<Radio />} label={`All connected recipients (${allAudienceCounts.clients} clients, ${allAudienceCounts.brokers} brokers, ${allAudienceCounts.telegram} Telegram, ${allAudienceCounts.whatsapp} WhatsApp)`} />
        <FormControlLabel value="GROUPS" control={<Radio />} label="Selected groups" />
      </RadioGroup>
      {audienceMode === "GROUPS" && <FormControl fullWidth size="small" sx={{ mt: 1 }} disabled={audienceLoading || audienceGroups.length === 0}>
        <InputLabel id="audience-groups-label">Groups</InputLabel>
        <Select
          labelId="audience-groups-label"
          multiple
          label="Groups"
          value={selectedAudienceGroupIds}
          onChange={event => {
            const value = event.target.value;
            const nextGroupIds = typeof value === "string" ? value.split(",") : value;
            void refreshPreviewForAudience(audienceMode, nextGroupIds);
          }}
          renderValue={selected => audienceGroups.filter(group => selected.includes(group.id)).map(group => group.name).join(", ")}
        >
          {audienceGroups.map(group => <MenuItem key={group.id} value={group.id}><Checkbox checked={selectedAudienceGroupIds.includes(group.id)} />{group.name} ({group.members.length})</MenuItem>)}
        </Select>
        <FormHelperText>
          {audienceGroups.length === 0 ? "Create a group from Connections > Groups first." : `${selectedAudienceClientCount} clients, ${selectedAudienceBrokerCount} brokers, ${selectedAudienceTelegramCount} Telegram and ${selectedAudienceWhatsAppCount} WhatsApp selected`}
          {selectedCustomDisclaimerText ? " Selected group disclaimer(s) will replace the RA disclaimer in this call." : ""}
        </FormHelperText>
      </FormControl>}
      {audienceMode === "GROUPS" && resolvedAudienceTemplate.template && !hasGroupTemplateConflict && <Alert severity="info" sx={{ mt: 1.5 }}>Using “{resolvedAudienceTemplate.template.name}” for the selected group{selectedAudienceGroupIds.length === 1 ? "" : "s"}.</Alert>}
      {hasGroupTemplateConflict && <Alert severity="warning" sx={{ mt: 1.5 }}>The selected groups use different templates, or only some have an assigned template. Select one group per call to use its matching template.</Alert>}
    </Paper>
    <Paper
      component="pre"
      variant="outlined"
      sx={{
        p: 2,
        m: 0,
        maxHeight: 420,
        overflow: "auto",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        fontFamily: "inherit",
        fontSize: "0.85rem",
        lineHeight: 1.6,
        backgroundColor: "#F8FAFF",
        borderColor: "#C7D2FE",
      }}
    >
      {audiencePreparedPreview?.message || ""}
    </Paper>
  </DialogContent>
  <DialogActions>
    <Button onClick={handleClosePreview} disabled={isSubmitting}>
      Back
    </Button>
    <Button
      variant="contained"
      onClick={handleConfirmPreview}
      disabled={isSubmitting || previewLoading || hasGroupTemplateConflict || !preparedPreview || (audienceMode === "GROUPS" && selectedAudienceGroupIds.length === 0)}
    >
      {isSubmitting
        ? isErrataMode
          ? "Creating Errata..."
          : "Publishing..."
        : isErrataMode
          ? "Create Errata"
          : "Publish Call"}
    </Button>
  </DialogActions>
</Dialog>

     <Dialog
  open={historyDialogOpen}
  onClose={() => setHistoryDialogOpen(false)}
  fullWidth
  maxWidth="sm"
>
  <DialogTitle>
    Recommendation Version History
  </DialogTitle>

  <DialogContent dividers>
    {historyLoading ? (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          py: 4,
        }}
      >
        <CircularProgress size={28} />
      </Box>
    ) : versionHistory.length === 0 ? (
      <Typography color="text.secondary">
        No version history found.
      </Typography>
    ) : (
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        {versionHistory.map((version) => (
          <Paper
            key={version.id}
            variant="outlined"
            sx={{
              p: 2,
              borderColor: version.is_latest
                ? "primary.main"
                : "divider",
              backgroundColor: version.is_latest
                ? "action.hover"
                : "background.paper",
            }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 1,
                mb: 1,
              }}
            >
              <Typography fontWeight={700}>
                Version {version.version_number}
              </Typography>

              <Box sx={{ display: "flex", gap: 1 }}>
                <Chip
                  size="small"
                  label={version.version_type}
                  color={
                    version.version_type === "ERRATA"
                      ? "warning"
                      : "default"
                  }
                />

                {version.is_latest && (
                  <Chip
                    size="small"
                    label="Latest"
                    color="primary"
                  />
                )}
              </Box>
            </Box>

            <Typography variant="body2">
              <strong>Stock:</strong>{" "}
              {version.display_name || version.symbol || "N/A"}
            </Typography>

            <Typography variant="body2">
              <strong>Action:</strong> {version.action || "N/A"}
            </Typography>

            <Typography variant="body2">
              <strong>Entry:</strong>{" "}
              {version.entry_price ||
                (version.entry_price_low &&
                version.entry_price_upper
                  ? `${version.entry_price_low} - ${version.entry_price_upper}`
                  : "N/A")}
            </Typography>

            <Typography variant="body2">
              <strong>Target:</strong>{" "}
              {version.target_price || "N/A"}
            </Typography>

            <Typography variant="body2">
              <strong>Stop Loss:</strong>{" "}
              {version.stop_loss || "N/A"}
            </Typography>

            <Typography variant="body2">
              <strong>Status:</strong>{" "}
              {version.status || "N/A"}
            </Typography>

            {version.errata_reason && (
              <>
                <Divider sx={{ my: 1 }} />

                <Typography variant="body2">
                  <strong>Errata Reason:</strong>{" "}
                  {version.errata_reason}
                </Typography>
              </>
            )}

            {version.published_message_text && (
              <>
                <Divider sx={{ my: 1.5 }} />
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    mb: 0.75,
                  }}
                >
                  <Typography variant="body2" fontWeight={700}>
                    Published Message
                  </Typography>
                  {version.message_template_version && (
                    <Chip
                      size="small"
                      variant="outlined"
                      color="primary"
                      label={`Template v${version.message_template_version}`}
                    />
                  )}
                </Box>
                <Paper
                  component="pre"
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    m: 0,
                    maxHeight: 260,
                    overflow: "auto",
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    fontFamily: "inherit",
                    fontSize: "0.75rem",
                    lineHeight: 1.55,
                    backgroundColor: "#F8FAFF",
                    borderColor: "#C7D2FE",
                  }}
                >
                  {version.published_message_text}
                </Paper>
              </>
            )}

            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 1 }}
            >
              Created:{" "}
              {new Date(version.created_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </Typography>
          </Paper>
        ))}
      </Box>
    )}
  </DialogContent>

<DialogActions>
  <Button onClick={() => setHistoryDialogOpen(false)}>
    Close
  </Button>
</DialogActions>
</Dialog> 

      </Box>
  );
};

export default NewRecommendation;
